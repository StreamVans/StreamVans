import React, { useCallback, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Divider, ListRow } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { depotMe } from "@/src/api/depot";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Parcel Receiving Staff → Account: who I am, my depot (read-only), help, sign out. No role or depot changes here. */
export default function DepotAccount() {
  const { profile, setProfile, signOut } = useAuth();
  const [me, setMe] = useState<any>(profile);

  useFocusEffect(useCallback(() => {
    depotMe().then((m) => { setMe(m); setProfile(m); }).catch(() => {});
  }, [setProfile]));

  const p = me || profile || {};
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" subtitle={p.email} testID="depot-account-header" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card testID="depot-profile">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={styles.avatar}><Ionicons name="cube" size={24} color={colors.onBrand} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>{p.email}</Text>
            </View>
            <Badge label="Parcel receiving" color={colors.brand} bg={colors.brandTint} icon="barcode" />
          </View>
          <Divider style={{ marginVertical: spacing.md }} />
          <Row label="Assigned depot" value={p.depotName || p.depotId || "—"} testID="depot-account-depot" />
          <Row label="Role" value="Parcel receiving staff" />
          <Row label="Account status" value={p.status === "active" ? "Active" : "Disabled"} last />
          <Text style={styles.note}>Your role and depot are set by your administrator. Ask your manager if either needs changing.</Text>
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>What this account can do</Text>
          <Text style={styles.body}>Scan and receive parcels at {p.depotName || "your depot"}, see today&rsquo;s receiving records and report damaged parcels, unreadable labels or discrepancies. Deliveries, payments, drivers and other depots aren&rsquo;t part of this role.</Text>
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Help</Text>
          <ListRow icon="call" title="Call the office" subtitle={COMPANY.phoneDisplay} onPress={() => Linking.openURL(`tel:${COMPANY.phoneDial}`)} testID="depot-call" />
          <Divider />
          <ListRow icon="document-text" title="Privacy policy" onPress={() => router.push("/legal/privacy" as any)} testID="depot-privacy" />
        </Card>

        <Button title="Sign out" icon="log-out" variant="ghost" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="depot-signout" />
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last, testID }: { label: string; value: string; last?: boolean; testID?: string }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]} testID={testID}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, flexShrink: 1 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 17 },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.brandDark, marginBottom: spacing.xs },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
