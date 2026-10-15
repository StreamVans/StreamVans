import React, { useCallback } from "react";
import { StyleSheet, Text, View, ScrollView } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Divider, ListRow, Stars } from "@/src/components/ui";
import { DeleteAccountCard } from "@/src/components/DeleteAccountCard";
import { useAuth } from "@/src/context/AuthContext";
import { deleteDriverAccount } from "@/src/api/client";
import { LEGAL } from "@/src/constants/legal";
import { driverStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverAccount() {
  const { profile, refreshDriver, signOut } = useAuth();

  useFocusEffect(useCallback(() => { refreshDriver(); }, []));

  const sm = driverStatusMeta(profile?.status);
  const v = profile?.verification || {};
  const docSummary = profile?.status === "verified" ? "Verified · keep documents in date"
    : v.allApproved ? "All approved · final check pending"
    : `${v.approved ?? 0} of ${v.requiredTotal ?? 7} approved${v.blockers?.length ? ` · ${v.blockers.length} outstanding` : ""}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" subtitle={profile?.email} variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={styles.avatar}><Ionicons name="car" size={24} color={colors.onAccent} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{profile?.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                <Stars rating={profile?.rating || 0} />
                <Text style={styles.meta}>{profile?.rating || 0} ({profile?.reviewCount || 0}) · {profile?.badge}</Text>
              </View>
            </View>
            <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          </View>
          <Divider style={{ marginVertical: spacing.md }} />
          <Text style={styles.meta}>{profile?.vehicleMakeModel || profile?.vehicleType} · {profile?.vehicleReg}</Text>
          <Text style={styles.meta}>Coverage: {profile?.coverageArea || "—"}</Text>
          {profile?.status === "rejected" && <Text style={styles.rejected}>Your application was not approved. {profile?.adminNote || ""}</Text>}
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Verification</Text>
          <ListRow icon="shield-checkmark" iconColor={profile?.status === "verified" ? colors.success : colors.accent} iconBg={profile?.status === "verified" ? colors.successTint : colors.accentTint} title="Verification documents" subtitle={docSummary} onPress={() => router.push("/(driver)/documents")} testID="account-documents" />
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Support</Text>
          <ListRow icon="help-circle" title="Help & Support" onPress={() => router.push("/(driver)/support")} />
          <Divider />
          <ListRow icon="notifications" title="Notifications" onPress={() => router.push("/(driver)/notifications")} />
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Legal</Text>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow icon="document-text" title={l.title} onPress={() => router.push(`/legal/${l.slug}`)} />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Button title="Sign out" variant="outline" icon="log-out" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="driver-signout" />

        <DeleteAccountCard onDelete={deleteDriverAccount} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading, fontSize: 18, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  rejected: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: spacing.md, lineHeight: 17 },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginBottom: spacing.md },
});
