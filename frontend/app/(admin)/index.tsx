import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { BrandHeader } from "@/src/components/BrandHeader";
import { Badge, Card, KPICard, Loader, SectionTitle, Segmented } from "@/src/components/ui";
import { NotificationBell } from "@/src/components/NotificationBell";
import { adminAlerts, adminListJobs, adminReporting, adminWebsiteSync } from "@/src/api/client";
import { courierDashboard, courierDispatch } from "@/src/api/courier";
import { WebsiteSyncStatus } from "@/src/components/WebsiteSyncCard";
import { PriceChangeBanner } from "@/src/components/PriceChangeBanner";
import { gbp, jobStatusMeta, paymentMeta, payoutStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Period = "week" | "month" | "all";

/** Admin → Overview: what needs attention first, then money (each measure separate), then recent jobs. */
export default function AdminDashboard() {
  const [period, setPeriod] = useState<Period>("week");
  const [r, setR] = useState<any>(null);
  const [sync, setSync] = useState<WebsiteSyncStatus | null>(null);
  const [courier, setCourier] = useState<any>(null);
  const [dispatch, setDispatch] = useState<any>(null);
  const [alerts, setAlerts] = useState<any>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    adminReporting(period).then(setR).catch(() => setR((p: any) => p));
    courierDashboard().then(setCourier).catch(() => setCourier(null));
    courierDispatch().then(setDispatch).catch(() => setDispatch(null));
    adminWebsiteSync().then(setSync).catch(() => setSync(null));
    adminAlerts().then(setAlerts).catch(() => setAlerts(null));
    adminListJobs().then((j) => setJobs(Array.isArray(j) ? j : [])).catch(() => {});
  }, [period]);
  usePolling(load, 15000);

  if (!r) return <View style={{ flex: 1, backgroundColor: colors.bg }}><BrandHeader greeting="Operations overview" /><Loader /></View>;

  const unreadAlerts = alerts?.total ?? 0;
  const exceptions = courier?.exceptions || 0;
  const uncovered = dispatch?.uncovered || 0;
  const attention: { key: string; icon: string; color: string; bg: string; label: string; to: string }[] = [];
  if (r.pendingDrivers) attention.push({ key: "drivers", icon: "people-outline", color: colors.brand, bg: colors.brandTint, label: `${r.pendingDrivers} driver application${r.pendingDrivers === 1 ? "" : "s"}`, to: "/(admin)/drivers" });
  if (r.payoutsAwaitingApproval) attention.push({ key: "approve", icon: "hourglass-outline", color: colors.warning, bg: colors.warningTint, label: `${gbp(r.payoutsAwaitingApproval)} payouts awaiting approval`, to: "/(admin)/finance" });
  if (r.payoutsDue) attention.push({ key: "payouts", icon: "cash-outline", color: colors.accent, bg: colors.accentTint, label: `${gbp(r.payoutsDue)} payouts due`, to: "/(admin)/finance" });
  if (r.refundsDue) attention.push({ key: "refunds", icon: "return-down-back-outline", color: colors.error, bg: colors.errorTint, label: `${gbp(r.refundsDue)} refunds due`, to: "/(admin)/finance?tab=refunds" });
  if (r.openDisputes) attention.push({ key: "disputes", icon: "alert-circle-outline", color: colors.error, bg: colors.errorTint, label: `${r.openDisputes} open dispute${r.openDisputes === 1 ? "" : "s"}`, to: "/(admin)/finance?tab=disputes" });
  if (exceptions) attention.push({ key: "exceptions", icon: "warning-outline", color: colors.warning, bg: colors.warningTint, label: `${exceptions} delivery exception${exceptions === 1 ? "" : "s"}`, to: "/(admin)/parcels" });
  if (uncovered) attention.push({ key: "uncovered", icon: "navigate-outline", color: colors.accent, bg: colors.accentTint, label: `${uncovered} route${uncovered === 1 ? "" : "s"} need a driver`, to: "/(admin)/routes" });
  if (r.discontinuedBookingsPending) attention.push({ key: "legacy", icon: "archive-outline", color: colors.textSecondary, bg: colors.surfaceSubtle, label: `${r.discontinuedBookingsPending} legacy rental booking${r.discontinuedBookingsPending === 1 ? "" : "s"} to review`, to: "/(admin)/bookings" });

  const recent = jobs.slice(0, 3);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BrandHeader right={<NotificationBell href="/(admin)/alerts" count={unreadAlerts} label="Alerts" />} testID="admin-home-header" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        <Text style={styles.h1} accessibilityRole="header">Operations overview</Text>
        <View style={{ marginBottom: spacing.lg }}>
          <Segmented options={[{ key: "week", label: "This week" }, { key: "month", label: "This month" }, { key: "all", label: "All time" }]} value={period} onChange={(k) => setPeriod(k as Period)} testID="overview-period" />
        </View>

        <PriceChangeBanner count={sync?.unreadPriceAlerts || 0} changes={sync?.lastChanges} />

        <Card style={{ marginBottom: spacing.lg }} testID="needs-attention">
          <Text style={styles.cardTitle}>Needs attention</Text>
          {attention.length === 0 ? (
            <View style={styles.allClear}><Ionicons name="checkmark-circle" size={20} color={colors.success} /><Text style={styles.allClearText}>All clear — nothing is waiting on you.</Text></View>
          ) : attention.map((a, i) => (
            <Pressable key={a.key} onPress={() => router.push(a.to as any)} style={[styles.attRow, i < attention.length - 1 && styles.attBorder]} accessibilityRole="button" testID={`attention-${a.key}`}>
              <View style={[styles.attIcon, { backgroundColor: a.bg }]}><Ionicons name={a.icon as any} size={18} color={a.color} /></View>
              <Text style={styles.attLabel}>{a.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </Card>

        <SectionTitle title="Payments and earnings" />
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Customer payments" value={gbp(r.customerPayments)} icon="card-outline" color={colors.brand} bg={colors.brandTint} /></View>
          <View style={styles.cell}><KPICard label="Platform commission" value={gbp(r.commission)} icon="stats-chart-outline" color={colors.brand} bg={colors.brandTint} /></View>
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Driver earnings" value={gbp(r.driverEarnings)} icon="person-outline" color={colors.accent} bg={colors.accentTint} /></View>
          <View style={styles.cell}><KPICard label="Bookings" value={r.totalBookings} icon="calendar-outline" color={colors.brand} bg={colors.brandTint} hint={r.directRevenue ? `${gbp(r.directRevenue)} direct` : undefined} /></View>
        </View>
        <Text style={styles.caption}>Paid transactions · {r.periodLabel}. Commission is 5% of customer payments; driver earnings are the remaining 95%.</Text>

        <SectionTitle title="Driver payouts" action="Finance" onAction={() => router.push("/(admin)/finance")} />
        <Card style={{ marginBottom: spacing.lg }} testID="payout-ledger">
          <Row label="Awaiting approval" value={gbp(r.payoutsAwaitingApproval)} meta={payoutStatusMeta("awaiting_approval")} onPress={() => router.push("/(admin)/finance?group=awaiting_approval" as any)} />
          <Row label="Held" value={gbp(r.payoutsHeld)} meta={payoutStatusMeta("held")} hint={r.heldReasons?.length ? r.heldReasons.map((h: any) => h.label).filter(Boolean).slice(0, 2).join(" · ") : undefined} onPress={() => router.push("/(admin)/finance?group=held" as any)} />
          <Row label="Due (approved, to pay)" value={gbp(r.payoutsDue)} meta={payoutStatusMeta("due")} onPress={() => router.push("/(admin)/finance?group=due" as any)} />
          <Row label={`Completed · ${r.periodLabel.toLowerCase()}`} value={gbp(r.payoutsCompleted)} meta={payoutStatusMeta("paid")} onPress={() => router.push("/(admin)/finance?group=paid" as any)} last />
        </Card>

        <SectionTitle title="Recent jobs" action="All jobs" onAction={() => router.push("/(admin)/jobs")} />
        {recent.length === 0 ? <Card><Text style={styles.caption}>No marketplace jobs yet.</Text></Card> : recent.map((j) => {
          const sm = jobStatusMeta(j.status);
          const pm = paymentMeta(j.paymentStatus);
          const po = payoutStatusMeta(j.payoutStatus);
          return (
            <Card key={j.id} style={{ marginBottom: spacing.sm }} onPress={() => router.push(`/(admin)/job/${j.id}` as any)} testID={`recent-job-${j.id}`}>
              <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
                <View style={styles.jobIcon}><Ionicons name="bus-outline" size={22} color={colors.brand} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.jobTitle} numberOfLines={1}>{j.jobType}</Text>
                  <Text style={styles.jobMeta} numberOfLines={1}>{j.pickupArea || "—"} → {j.deliveryArea || "—"}{j.demo ? " · demo" : ""}</Text>
                  <View style={{ flexDirection: "row", gap: 6, marginTop: spacing.sm, flexWrap: "wrap" }}>
                    <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                    <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                  </View>
                  {j.payoutStatus ? <Text style={styles.payoutLine}>Payout: <Text style={{ color: po.color, fontFamily: fonts.semibold }}>{po.label.toLowerCase()}</Text></Text> : null}
                </View>
                <Text style={styles.amt}>{j.acceptedAmount ? gbp(j.acceptedAmount) : j.budget ? (/^\d+(\.\d+)?$/.test(String(j.budget)) ? gbp(Number(j.budget)) : j.budget) : "—"}</Text>
              </View>
              <View style={styles.viewRow}><Text style={styles.viewText}>View details</Text><Ionicons name="chevron-forward" size={16} color={colors.brand} /></View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Row({ label, value, meta, hint, onPress, last }: { label: string; value: string; meta: { color: string; icon: string }; hint?: string; onPress?: () => void; last?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.row, last && { borderBottomWidth: 0 }]} accessibilityRole="button">
      <Ionicons name={meta.icon as any} size={16} color={meta.color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.rowHint} numberOfLines={1}>{hint}</Text> : null}
      </View>
      <Text style={styles.rowValue}>{value}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  h1: { fontFamily: fonts.display, fontSize: 24, color: colors.brandDark, letterSpacing: -0.4, marginBottom: spacing.md },
  cardTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.text, marginBottom: spacing.sm },
  allClear: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  allClearText: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  attRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, minHeight: 52 },
  attBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  attIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  attLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  grid: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  cell: { flex: 1 },
  caption: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginBottom: spacing.lg, lineHeight: 17 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 44 },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  rowHint: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  rowValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  jobIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  jobTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  jobMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  payoutLine: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: spacing.sm },
  amt: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  viewRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  viewText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.brand },
});
