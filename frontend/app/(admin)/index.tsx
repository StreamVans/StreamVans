import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Card, KPICard, Loader, SectionTitle } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { adminReporting, adminStripeStatus, adminWebsiteSync } from "@/src/api/client";
import { courierDashboard, courierDispatch } from "@/src/api/courier";
import { WebsiteSyncCard, WebsiteSyncStatus } from "@/src/components/WebsiteSyncCard";
import { PriceChangeBanner } from "@/src/components/PriceChangeBanner";
import { gbp } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function AdminDashboard() {
  const { signOut } = useAuth();
  const [r, setR] = useState<any>(null);
  const [stripe, setStripe] = useState<any>(null);
  const [sync, setSync] = useState<WebsiteSyncStatus | null>(null);
  const [courier, setCourier] = useState<any>(null);
  const [dispatch, setDispatch] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => {
    adminReporting().then(setR).catch(() => setR(null));
    courierDashboard().then(setCourier).catch(() => setCourier(null));
    courierDispatch().then(setDispatch).catch(() => setDispatch(null));
    adminStripeStatus().then(setStripe).catch(() => setStripe(null));
    adminWebsiteSync().then(setSync).catch(() => setSync(null));
  }, []);
  usePolling(load, 15000);

  if (!r) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Overview" /><Loader /></View>;

  const alerts = [
    { label: "Payouts due", value: gbp(r.payoutsDue), icon: "cash", color: colors.warning, bg: colors.warningTint },
    { label: "Refunds due", value: gbp(r.refundsDue), icon: "return-down-back", color: colors.error, bg: colors.errorTint },
    { label: "Open disputes", value: r.openDisputes, icon: "warning", color: colors.error, bg: colors.errorTint },
    { label: "Pending drivers", value: r.pendingDrivers, icon: "hourglass", color: colors.brand, bg: colors.brandTint },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Overview" subtitle="StreamVans operations" right={<Text style={styles.logout} onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }}>Sign out</Text>} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        <PriceChangeBanner count={sync?.unreadPriceAlerts || 0} changes={sync?.lastChanges} />
        <SectionTitle title="Revenue" />
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="GMV (paid)" value={gbp(r.gmv)} icon="trending-up" color={colors.success} bg={colors.successTint} /></View>
          <View style={styles.cell}><KPICard label="Commission (5%)" value={gbp(r.commission)} icon="pie-chart" color={colors.brand} bg={colors.brandTint} /></View>
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Driver earnings" value={gbp(r.driverEarnings)} icon="wallet" color={colors.accent} bg={colors.accentTint} /></View>
          <View style={styles.cell}><KPICard label="Bookings" value={r.totalBookings} icon="calendar" color={colors.brandDark} bg={colors.brandTint} /></View>
        </View>

        <SectionTitle title="Needs attention" />
        <View style={styles.grid}>
          {alerts.map((a) => <View key={a.label} style={styles.cell}><KPICard label={a.label} value={a.value} icon={a.icon} color={a.color} bg={a.bg} /></View>)}
        </View>

        <SectionTitle title="Courier today" action="Parcels" onAction={() => router.push("/(admin)/parcels")} />
        {courier ? (
          <>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Expected" value={courier.parcels?.expected || 0} icon="time" color={colors.textSecondary} bg={colors.surfaceSubtle} /></View>
              <View style={styles.cell}><KPICard label="Received" value={(courier.parcels?.received || 0) + (courier.parcels?.sorted || 0) + (courier.parcels?.allocated || 0) + (courier.parcels?.out_for_delivery || 0) + (courier.parcels?.delivered || 0) + (courier.parcels?.failed || 0)} icon="download" color={colors.brand} bg={colors.brandTint} hint={`${courier.parcels?.sorted || 0} sorted`} /></View>
            </View>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Unallocated" value={(courier.parcels?.received || 0) + (courier.parcels?.sorted || 0)} icon="git-branch" color={colors.brandBright} bg={colors.brandTint} /></View>
              <View style={styles.cell}><KPICard label="Active routes" value={courier.rounds?.dispatched || 0} icon="navigate" color={colors.accent} bg={colors.accentTint} hint={`${dispatch?.uncovered || 0} need a driver`} /></View>
            </View>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Delivered" value={courier.parcels?.delivered || 0} icon="checkmark-circle" color={colors.success} bg={colors.successTint} hint={`${courier.successRate}% success`} /></View>
              <View style={styles.cell}><KPICard label="Failed" value={courier.parcels?.failed || 0} icon="alert-circle" color={colors.error} bg={colors.errorTint} hint={`${courier.exceptions || 0} exceptions`} /></View>
            </View>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Available drivers" value={dispatch?.availableDrivers?.length ?? "—"} icon="people" color={colors.brandDark} bg={colors.surfaceSubtle} hint={`${dispatch?.driverCount ?? 0} verified`} /></View>
              <View style={styles.cell}><KPICard label="Returns" value={courier.returns || 0} icon="return-down-back" color={colors.warning} bg={colors.warningTint} /></View>
            </View>
          </>
        ) : <Card style={{ marginBottom: spacing.md }}><Text style={styles.rowLabel}>Courier data unavailable.</Text></Card>}

        <SectionTitle title="Marketplace jobs" />
        <Card>
          <Row label="Total jobs" value={r.totalJobs} />
          <Row label="Open (bidding)" value={r.openJobs} />
          <Row label="Active (in progress)" value={r.activeJobs} />
          <Row label="Completed" value={r.completedJobs} />
          <Row label="Cancelled" value={r.cancelledJobs} last />
        </Card>

        <SectionTitle title="Website sync" />
        <WebsiteSyncCard sync={sync} onSynced={setSync} />

        <SectionTitle title="Payments (Stripe)" />
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
            <Badge
              label={stripe?.mode === "live" ? "LIVE MODE" : "TEST MODE"}
              color={stripe?.mode === "live" ? colors.success : colors.warning}
              bg={stripe?.mode === "live" ? colors.successTint : colors.warningTint}
              icon="card"
            />
            {stripe?.accountName ? <Text style={styles.stripeAcct}>{stripe.accountName}</Text> : null}
          </View>
          <Row label="API key" value={stripe ? (stripe.keyValid ? "Valid ✓" : "Invalid ✕") : "Checking…"} />
          <Row label="Charges" value={stripe?.chargesEnabled ? "Enabled ✓" : "Disabled"} />
          <Row label="Payouts" value={stripe?.payoutsEnabled ? "Enabled ✓" : "Disabled"} last />
          {stripe?.mode !== "live" && (
            <Text style={styles.stripeNote}>
              Test mode — no real money moves. To go live: replace STRIPE_SECRET_KEY with your sk_live key in the deployment environment settings and redeploy. This panel turns green when the live key is valid.
            </Text>
          )}
        </Card>

        <SectionTitle title="Drivers" />
        <Card>
          <Row label="Total drivers" value={r.totalDrivers} />
          <Row label="Verified" value={r.verifiedDrivers} />
          <Row label="Pending review" value={r.pendingDrivers} />
          <Row label="Featured" value={r.featuredDrivers} last />
        </Card>
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: any; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginBottom: spacing.sm },
  cell: { width: "47%", flexGrow: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  logout: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  stripeAcct: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  stripeNote: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 17 },
});
