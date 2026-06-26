import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { ScreenHeader } from "@/src/components/Header";
import { Avatar, Badge, Button, Card, Divider, ListRow, Stars } from "@/src/components/ui";
import { ContactRow } from "@/src/components/WhatsAppBar";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, fontSize, spacing } from "@/src/theme/theme";

const LEGAL = [
  { slug: "driver-terms", title: "Driver & Partner Terms" },
  { slug: "privacy", title: "Privacy Policy" },
  { slug: "terms", title: "Terms & Conditions" },
];

export default function DriverAccount() {
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<any>(null);

  const load = useCallback(async () => {
    try {
      setProfile(await api("/driver/profile"));
    } catch {
      setProfile(null);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const doSignOut = async () => {
    await signOut();
    router.replace("/(auth)/welcome");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg }}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user?.name} size={56} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.name}</Text>
              <Text style={styles.email}>{user?.email}</Text>
            </View>
            <Badge label="Driver" color={colors.accent} bg={colors.accentTint} icon="car-sport" />
          </View>
          {profile && (
            <View style={styles.stats}>
              <View style={styles.stat}>
                <Stars rating={profile.rating} size={14} />
                <Text style={styles.statLabel}>{profile.rating || 0} rating</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{profile.completed_jobs || 0}</Text>
                <Text style={styles.statLabel}>jobs done</Text>
              </View>
              <View style={styles.stat}>
                <Badge label={(profile.status || "pending").toUpperCase()} color={profile.status === "approved" ? colors.success : colors.warning} bg={profile.status === "approved" ? colors.successTint : colors.warningTint} />
              </View>
            </View>
          )}
        </Card>

        <Card>
          <Text style={styles.h}>Driver support</Text>
          <Text style={styles.muted}>Questions about jobs, payouts or verification? Contact the StreamVans team.</Text>
          <View style={{ marginTop: spacing.md }}>
            <ContactRow />
          </View>
        </Card>

        <Card>
          <Text style={styles.h}>Legal & policies</Text>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow icon="shield-checkmark" title={l.title} onPress={() => router.push(`/legal/${l.slug}` as any)} testID={`legal-${l.slug}`} />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Button title="Sign out" icon="log-out" variant="ghost" onPress={doSignOut} testID="sign-out" />
        <Text style={styles.footer}>{COMPANY.name} · {COMPANY.phoneDisplay}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 18, color: colors.text },
  email: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  stats: { flexDirection: "row", justifyContent: "space-around", marginTop: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.divider },
  stat: { alignItems: "center", gap: 4 },
  statValue: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  statLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.sm },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  footer: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.md },
});
