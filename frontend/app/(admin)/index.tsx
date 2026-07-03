import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Card, KPICard, Loader, SectionTitle } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { adminReporting } from "@/src/api/client";
import { gbp } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function AdminDashboard() {
  const { signOut } = useAuth();
  const [r, setR] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { adminReporting().then(setR).catch(() => setR(null)); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!r) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Dashboard" /><Loader /></View>;

  const alerts = [
    { label: "Payouts due", value: gbp(r.payoutsDue), icon: "cash", color: colors.warning, bg: colors.warningTint },
    { label: "Refunds due", value: gbp(r.refundsDue), icon: "return-down-back", color: colors.error, bg: colors.errorTint },
    { label: "Open disputes", value: r.openDisputes, icon: "warning", color: colors.error, bg: colors.errorTint },
    { label: "Pending drivers", value: r.pendingDrivers, icon: "hourglass", color: colors.brand, bg: colors.brandTint },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Operations" subtitle="StreamVans admin" right={<Text style={styles.logout} onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }}>Sign out</Text>} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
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

        <SectionTitle title="Marketplace jobs" />
        <Card>
          <Row label="Total jobs" value={r.totalJobs} />
          <Row label="Open (bidding)" value={r.openJobs} />
          <Row label="Active (in progress)" value={r.activeJobs} />
          <Row label="Completed" value={r.completedJobs} />
          <Row label="Cancelled" value={r.cancelledJobs} last />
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
});
