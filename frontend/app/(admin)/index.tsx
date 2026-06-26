import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Card, KPICard, Loader, SectionTitle } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { gbp, serviceLabel, statusMeta, vehicleLabel } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [d, setD] = useState<any>(null);
  const [reports, setReports] = useState<any>(null);
  const [calendar, setCalendar] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [dash, rep, cal] = await Promise.all([api("/admin/dashboard"), api("/admin/reports"), api("/admin/calendar")]);
      setD(dash);
      setReports(rep);
      setCalendar(cal || []);
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !d) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Dashboard" />
        <Loader />
      </View>
    );
  }

  const maxVeh = Math.max(1, ...Object.values(reports?.jobs_per_vehicle || { x: 1 }).map((n: any) => n));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={`Hi, ${user?.name?.split(" ")[0] || "team"}`} subtitle="StreamVans operations" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
      >
        <View style={styles.kpiGrid}>
          <KPICard label="Today's jobs" value={d.today_jobs} icon="today" color={colors.brand} bg={colors.brandTint} />
          <KPICard label="Pending quotes" value={d.pending_quotes} icon="pricetag" color={colors.warning} bg={colors.warningTint} />
        </View>
        <View style={styles.kpiGrid}>
          <KPICard label="Unpaid deposits" value={d.unpaid_deposits} icon="alert-circle" color={colors.error} bg={colors.errorTint} />
          <KPICard label="Active jobs" value={d.active_jobs} icon="navigate" color={colors.accent} bg={colors.accentTint} />
        </View>
        <View style={styles.kpiGrid}>
          <KPICard label="Revenue (7d)" value={gbp(d.revenue_week)} icon="trending-up" color={colors.success} bg={colors.successTint} />
          <KPICard label="Drivers" value={`${d.approved_drivers}/${d.approved_drivers + d.pending_drivers}`} icon="people" color={colors.brand} bg={colors.brandTint} hint={`${d.pending_drivers} pending`} />
        </View>

        {/* Urgent */}
        <View style={{ marginTop: spacing.xl }}>
          <SectionTitle title="Needs attention" action="All bookings" onAction={() => router.push("/(admin)/bookings" as any)} />
          {(d.urgent || []).length === 0 ? (
            <Card flat><Text style={styles.muted}>Nothing urgent — all jobs have drivers assigned.</Text></Card>
          ) : (
            (d.urgent || []).map((b: any) => {
              const sm = statusMeta(b.status);
              return (
                <Card key={b.id} flat style={{ marginBottom: spacing.sm }} onPress={() => router.push("/(admin)/bookings" as any)} testID={`urgent-${b.id}`}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.urgentTitle}>{serviceLabel(b.service)} · {b.reference}</Text>
                      <Text style={styles.muted}>{b.pickup_postcode} → {b.dropoff_postcode} · needs driver</Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: sm.bg }]}>
                      <Text style={[styles.badgeText, { color: sm.color }]}>{sm.label}</Text>
                    </View>
                  </View>
                </Card>
              );
            })
          )}
        </View>

        {/* Reports */}
        <View style={{ marginTop: spacing.xl }}>
          <SectionTitle title="Reports" />
          <Card>
            <View style={styles.reportRow}>
              <Report label="Revenue (completed)" value={gbp(reports?.revenue_total)} />
              <Report label="Completed" value={reports?.completed} />
              <Report label="Cancelled" value={reports?.cancelled} />
            </View>
            <Text style={styles.subH}>Jobs per vehicle</Text>
            {Object.keys(reports?.jobs_per_vehicle || {}).length === 0 ? (
              <Text style={styles.muted}>No completed jobs yet.</Text>
            ) : (
              Object.entries(reports.jobs_per_vehicle).map(([k, v]: any) => (
                <View key={k} style={styles.vehRow}>
                  <Text style={styles.vehLabel}>{vehicleLabel(k)}</Text>
                  <View style={styles.vehBarTrack}><View style={[styles.vehBarFill, { width: `${(v / maxVeh) * 100}%` }]} /></View>
                  <Text style={styles.vehVal}>{v}</Text>
                </View>
              ))
            )}
            <Text style={styles.subH}>Driver performance</Text>
            {(reports?.driver_performance || []).slice(0, 4).map((dp: any) => (
              <View key={dp.name} style={styles.dpRow}>
                <Text style={styles.dpName}>{dp.name}</Text>
                <Text style={styles.dpMeta}>{dp.completed_jobs} jobs · ★{dp.rating || 0} · {gbp(dp.earnings)}</Text>
              </View>
            ))}
          </Card>
        </View>

        {/* Calendar */}
        <View style={{ marginTop: spacing.xl }}>
          <SectionTitle title="Calendar" action="Inbox" onAction={() => router.push("/(admin)/inbox" as any)} />
          <Card>
            <View style={styles.calHead}>
              <Ionicons name="calendar" size={18} color={colors.brand} />
              <Text style={styles.calHeadText}>{calendar.length} events synced to {COMPANY.email}</Text>
            </View>
            {calendar.slice(0, 3).map((e) => (
              <View key={e.id} style={styles.calRow}>
                <View style={styles.calDot} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.calTitle} numberOfLines={1}>{e.title}</Text>
                  <Text style={styles.muted}>{e.start} · {e.location}</Text>
                </View>
              </View>
            ))}
            {calendar.length === 0 && <Text style={styles.muted}>Confirmed bookings appear here automatically.</Text>}
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

function Report({ label, value }: { label: string; value: any }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.reportValue}>{value}</Text>
      <Text style={styles.reportLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  kpiGrid: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  urgentTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  badge: { paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radius.pill },
  badgeText: { fontFamily: fonts.semibold, fontSize: 11 },
  reportRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: spacing.lg },
  reportValue: { fontFamily: fonts.display, fontSize: 20, color: colors.text },
  reportLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  subH: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary, marginTop: spacing.md, marginBottom: spacing.sm },
  vehRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  vehLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.text, width: 110 },
  vehBarTrack: { flex: 1, height: 8, backgroundColor: colors.surfaceSubtle, borderRadius: 4, overflow: "hidden" },
  vehBarFill: { height: 8, backgroundColor: colors.brand, borderRadius: 4 },
  vehVal: { fontFamily: fonts.semibold, fontSize: 12, color: colors.text, width: 20, textAlign: "right" },
  dpRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 6 },
  dpName: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  dpMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  calHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md },
  calHeadText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, flex: 1 },
  calRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  calDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success },
  calTitle: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
});
