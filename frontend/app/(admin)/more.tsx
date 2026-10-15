import React, { useCallback, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, ListRow, SectionTitle } from "@/src/components/ui";
import { WebsiteSyncCard, WebsiteSyncStatus } from "@/src/components/WebsiteSyncCard";
import { useAuth } from "@/src/context/AuthContext";
import { usePolling } from "@/src/hooks/use-polling";
import { SITE_ORIGIN, adminStripeStatus, adminWebsiteSync } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Admin → More: bookings, finance, courier ops & settings, integrations (website sync, Stripe) and the web dashboard. */
export default function AdminMore() {
  const { signOut, profile } = useAuth();
  const [stripe, setStripe] = useState<any>(null);
  const [sync, setSync] = useState<WebsiteSyncStatus | null>(null);
  const load = useCallback(() => {
    adminStripeStatus().then(setStripe).catch(() => setStripe(null));
    adminWebsiteSync().then(setSync).catch(() => setSync(null));
  }, []);
  usePolling(load, 30000);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="More" subtitle={profile?.email || "Staff"} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <SectionTitle title="Operations" />
        <Card style={{ marginBottom: spacing.md }}>
          <ListRow icon="calendar" title="Bookings" subtitle="Direct bookings · status · calendar sync" onPress={() => router.push("/(admin)/bookings")} testID="more-bookings" />
          <ListRow icon="cash" iconColor={colors.success} iconBg={colors.successTint} title="Finance" subtitle="Payouts · refunds · disputes" onPress={() => router.push("/(admin)/finance")} testID="more-finance" />
          <ListRow icon="cube" iconColor={colors.accent} iconBg={colors.accentTint} title="Parcels" subtitle="Batches · scanning · exceptions · returns" onPress={() => router.push("/(admin)/parcels")} testID="more-parcels" />
          <ListRow icon="navigate" iconColor={colors.accent} iconBg={colors.accentTint} title="Routes & dispatch" subtitle="Assign drivers · shifts · late routes" onPress={() => router.push("/(admin)/routes")} testID="more-routes" />
          <ListRow icon="settings" iconColor={colors.brandDark} iconBg={colors.surfaceSubtle} title="Courier settings" subtitle="Partners · depots · delivery areas" onPress={() => router.push("/(admin)/courier/settings")} testID="more-courier-settings" />
          <ListRow icon="barcode" iconColor={colors.brand} iconBg={colors.brandTint} title="Depot receiving staff" subtitle="Restricted scan-and-receive accounts · receiving log" onPress={() => router.push("/(admin)/depot-staff" as any)} testID="more-depot-staff" />
          <ListRow icon="chatbox-ellipses" iconColor={colors.brandDark} iconBg={colors.surfaceSubtle} title="Messages log" subtitle="SMS & WhatsApp sent via Twilio · delivery status" onPress={() => router.push("/(admin)/messages")} testID="more-messages" />
          <ListRow icon="notifications" title="Alerts" subtitle="Price changes · applications · exceptions · alert delivery settings" onPress={() => router.push("/(admin)/alerts")} testID="more-alerts" />
        </Card>

        <SectionTitle title="Website sync" />
        <WebsiteSyncCard sync={sync} onSynced={setSync} />

        <SectionTitle title="Payments (Stripe)" />
        <Card style={{ marginBottom: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
            <Badge label={stripe?.mode === "live" ? "LIVE MODE" : "TEST MODE"} color={stripe?.mode === "live" ? colors.success : colors.warning} bg={stripe?.mode === "live" ? colors.successTint : colors.warningTint} icon="card" />
            {stripe?.accountName ? <Text style={styles.note}>{stripe.accountName}</Text> : null}
          </View>
          <Row label="API key" value={stripe ? (stripe.keyValid ? "Valid ✓" : "Invalid ✕") : "Checking…"} />
          <Row label="Charges" value={stripe?.chargesEnabled ? "Enabled ✓" : "Disabled"} />
          <Row label="Payouts" value={stripe?.payoutsEnabled ? "Enabled ✓" : "Disabled"} last />
          {stripe?.mode !== "live" && <Text style={styles.note}>Test mode — no real money moves. To go live, replace STRIPE_SECRET_KEY with your sk_live key in the deployment settings and redeploy.</Text>}
        </Card>

        <SectionTitle title="Full web dashboard" />
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.note}>Bulk manifest processing, partner configuration, financial reconciliation and advanced reporting live in the staff web portal — same data, same login.</Text>
          <Button title="Open staff portal" icon="open-outline" variant="outline" onPress={() => Linking.openURL(`${SITE_ORIGIN}/staff`)} style={{ marginTop: spacing.sm }} testID="more-web-portal" />
        </Card>

        <Button title="Sign out" icon="log-out" variant="ghost" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="more-signout" />
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: spacing.xs },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
});
