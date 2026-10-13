import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, KPICard, ListRow, Loader, SectionTitle } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { NotificationBell } from "@/src/components/NotificationBell";
import { RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { useAuth } from "@/src/context/AuthContext";
import { driverCheckIn, driverCheckOut, driverMyJobs, driverShift, myBids } from "@/src/api/client";
import { driverRoutes } from "@/src/api/courier";
import { fmtDate, fmtTime, todayIso } from "@/src/utils/courier";
import { gbp, jobStatusMeta } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const ACTIVE = ["accepted", "paid", "en_route", "loading", "delivered"];

/** Driver → Dashboard: today at a glance (routes + jobs), earnings status and quick actions. */
export default function DriverDashboard() {
  const { profile, refreshDriver } = useAuth();
  const toast = useToast();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [shift, setShift] = useState<any | null>(null);
  const [shiftBusy, setShiftBusy] = useState(false);
  const [bids, setBids] = useState<any[]>([]);
  const [routes, setRoutes] = useState<{ today: string; routes: any[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    driverMyJobs().then(setJobs).catch(() => setJobs([]));
    myBids().then(setBids).catch(() => {});
    driverRoutes().then(setRoutes).catch(() => setRoutes({ today: todayIso(), routes: [] }));
    driverShift().then(setShift).catch(() => {});
  }, []);

  const toggleShift = async () => {
    setShiftBusy(true);
    try {
      const r = shift?.onShift ? await driverCheckOut() : await driverCheckIn();
      setShift({ ...shift, shift: r.shift, onShift: r.onShift });
      toast.show(r.onShift ? "Checked in — have a great shift!" : `Checked out · ${r.shift?.minutes ?? 0} min worked`, "success");
      refreshDriver();
    } catch (e: any) { toast.show(e.message || "Could not update shift", "error"); }
    finally { setShiftBusy(false); }
  };
  usePolling(load, 15000);

  const verified = profile?.status === "verified";
  if (jobs === null || routes === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Dashboard" variant="driver" /><Loader /></View>;

  const today = routes.today || todayIso();
  const todayRoutes = routes.routes.filter((r) => r.deliveryDate === today && r.dispatchStage !== "completed");
  const activeJobs = jobs.filter((j) => ACTIVE.includes(j.status));
  const todayJobs = activeJobs.filter((j) => j.date === today);
  const openBids = bids.filter((b) => b.status === "pending" && b.jobStatus === "open");
  const pendingPay = jobs.filter((j) => j.status === "completed" && j.payoutStatus !== "paid").reduce((s, j) => s + (j.driverEarnings || 0), 0);
  const paidThisMonth = jobs.filter((j) => j.status === "completed" && j.payoutStatus === "paid" && String(j.date || "").slice(0, 7) === today.slice(0, 7)).reduce((s, j) => s + (j.driverEarnings || 0), 0);
  const parcelsToday = todayRoutes.reduce((s, r) => s + (r.parcelCount || 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={`Hi ${(profile?.name || "Driver").split(" ")[0]}`} subtitle={fmtDate(today)} variant="driver" right={<NotificationBell href="/(driver)/notifications" light />} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {!verified ? (
          <Pressable onPress={() => router.push("/(driver)/account")} style={styles.banner} testID="dash-verify-banner">
            <Ionicons name="shield-half" size={20} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>Verification {profile?.status === "pending" ? "in progress" : "needed"}</Text>
              <Text style={styles.bannerSub}>Routes and job bids unlock once your documents are approved.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.accent} />
          </Pressable>
        ) : (
          <Card style={{ marginBottom: spacing.md }} testID="dash-shift">
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.shiftTitle}>{shift?.onShift ? "On shift" : shift?.shift?.checkedOutAt ? "Shift finished" : "Not checked in"}</Text>
                <Text style={styles.shiftSub}>
                  {shift?.onShift ? `Since ${fmtTime(shift.shift.checkedInAt)} · dispatch can see you're working` : shift?.shift?.checkedOutAt ? `${fmtTime(shift.shift.checkedInAt)}–${fmtTime(shift.shift.checkedOutAt)} · ${shift.shift.minutes ?? 0} min` : "Check in when you start so routes can be assigned to you"}
                </Text>
              </View>
              <Badge label={`${profile?.badge || "Verified"}`} icon="shield-checkmark" />
            </View>
            <Button small title={shift?.onShift ? "Check out" : "Check in"} icon={shift?.onShift ? "log-out" : "log-in"} variant={shift?.onShift ? "outline" : "success"} onPress={toggleShift} loading={shiftBusy} style={{ marginTop: spacing.sm }} testID="dash-shift-toggle" />
          </Card>
        )}

        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Parcels today" value={parcelsToday} icon="cube" color={colors.accent} bg={colors.accentTint} hint={`${todayRoutes.length} route${todayRoutes.length === 1 ? "" : "s"}`} /></View>
          <View style={styles.cell}><KPICard label="Active jobs" value={activeJobs.length} icon="briefcase" color={colors.brand} bg={colors.brandTint} hint={`${todayJobs.length} today`} /></View>
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Open bids" value={openBids.length} icon="pricetags" color={colors.brandBright} bg={colors.brandTint} /></View>
          <View style={styles.cell}><KPICard label="Awaiting payout" value={gbp(pendingPay)} icon="hourglass" color={colors.warning} bg={colors.warningTint} hint={`${gbp(paidThisMonth)} paid this month`} /></View>
        </View>

        <SectionTitle title="Today's deliveries" action={todayRoutes.length ? "All routes" : undefined} onAction={() => router.push("/(driver)/routes")} />
        {todayRoutes.length === 0 && todayJobs.length === 0 ? (
          <Card style={{ marginBottom: spacing.md }}>
            <Text style={styles.muted}>Nothing scheduled for today. Check Available Jobs or wait for a route from the depot.</Text>
          </Card>
        ) : (
          <Card style={{ marginBottom: spacing.md }}>
            {todayRoutes.map((r) => (
              <ListRow
                key={r.id}
                icon="map"
                iconColor={colors.accent}
                iconBg={colors.accentTint}
                title={`Route ${r.partnerRouteId || r.id}`}
                subtitle={`${r.parcelCount} parcels · ${r.stopCount} stops · ${r.areaCode}${r.zoneName ? ` · ${r.zoneName}` : ""}`}
                right={<RoundStageBadge stage={r.dispatchStage} />}
                onPress={() => router.push(`/(driver)/route/${r.id}` as any)}
                testID={`dash-route-${r.id}`}
              />
            ))}
            {todayJobs.map((j) => (
              <ListRow
                key={j.id}
                icon="briefcase"
                title={j.jobType}
                subtitle={`${j.pickupArea || ""} → ${j.deliveryArea || ""} · ${j.timeSlot || ""}`}
                right={<Badge label={jobStatusMeta(j.status).label} color={jobStatusMeta(j.status).color} bg={jobStatusMeta(j.status).bg} />}
                onPress={() => router.push(`/(driver)/job/${j.id}` as any)}
                testID={`dash-job-${j.id}`}
              />
            ))}
          </Card>
        )}

        <SectionTitle title="Quick actions" />
        <View style={styles.actions}>
          {[
            { key: "jobs", label: "Available jobs", icon: "briefcase", to: "/(driver)/jobs" },
            { key: "my-jobs", label: "My jobs", icon: "cube", to: "/(driver)/my-jobs", count: activeJobs.length },
            { key: "bids", label: "My bids", icon: "pricetags", to: "/(driver)/bids", count: openBids.length },
            { key: "scan", label: "Scan parcel", icon: "barcode", to: "/(driver)/scan" },
            { key: "routes", label: "My routes", icon: "map", to: "/(driver)/routes", count: todayRoutes.length },
            { key: "earnings", label: "Earnings", icon: "wallet", to: "/(driver)/earnings" },
          ].map((a) => (
            <Pressable key={a.key} onPress={() => router.push(a.to as any)} style={styles.action} testID={`dash-action-${a.key}`}>
              <View style={styles.actionIcon}><Ionicons name={a.icon as any} size={20} color={colors.accent} /></View>
              <Text style={styles.actionLabel}>{a.label}</Text>
              {a.count ? <View style={styles.count}><Text style={styles.countText}>{a.count}</Text></View> : null}
            </Pressable>
          ))}
        </View>

        {activeJobs.filter((j) => j.date !== today).length > 0 ? (
          <>
            <SectionTitle title="Upcoming jobs" action="My jobs" onAction={() => router.push("/(driver)/my-jobs")} />
            <Card>
              {activeJobs.filter((j) => j.date !== today).slice(0, 4).map((j) => (
                <ListRow key={j.id} icon="calendar" title={j.jobType} subtitle={`${fmtDate(j.date)} · ${j.pickupArea || ""} → ${j.deliveryArea || ""}`} right={<Text style={styles.amt}>{gbp(j.driverEarnings || j.acceptedAmount)}</Text>} onPress={() => router.push(`/(driver)/job/${j.id}` as any)} />
              ))}
            </Card>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.accentTint, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  bannerTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  bannerSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  shiftTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  shiftSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 16 },
  grid: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  cell: { flex: 1 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md },
  action: { width: "31%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, minHeight: 84 },
  actionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentTint, alignItems: "center", justifyContent: "center" },
  actionLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.text, textAlign: "center" },
  count: { position: "absolute", top: 8, right: 8, backgroundColor: colors.accent, borderRadius: 9, minWidth: 18, height: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  countText: { fontFamily: fonts.semibold, fontSize: 10, color: "#FFFFFF" },
  amt: { fontFamily: fonts.heading, fontSize: 14, color: colors.success },
});
