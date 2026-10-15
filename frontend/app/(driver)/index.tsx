import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { BrandHeader } from "@/src/components/BrandHeader";
import { Badge, Button, Card, KPICard, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { NotificationBell } from "@/src/components/NotificationBell";
import { RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { useAuth } from "@/src/context/AuthContext";
import { driverCheckIn, driverCheckOut, driverMyJobs, driverShift } from "@/src/api/client";
import { driverRoutes } from "@/src/api/courier";
import { readQueue, syncQueuedScans } from "@/src/utils/offlineScans";
import { fmtTime, todayIso } from "@/src/utils/courier";
import { gbp, jobStatusMeta } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const ACTIVE = ["accepted", "paid", "en_route", "loading", "delivered"];
const OPEN_ROUTE = ["awaiting_driver", "driver_accepted", "dispatched"];
const isNetworkError = (e: any) => !e?.status;
const longDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** Driver → Today: the active route and next stop come first, then earnings status and the way to more work.
 *  Loads are cached in state so a dropped connection keeps the last good view with an offline banner. */
export default function DriverDashboard() {
  const { profile, refreshDriver } = useAuth();
  const toast = useToast();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [shift, setShift] = useState<any | null>(null);
  const [shiftBusy, setShiftBusy] = useState(false);
  const [routes, setRoutes] = useState<{ today: string; routes: any[] } | null>(null);
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    let failures = 0;
    const onErr = (e: any) => { if (isNetworkError(e)) failures += 1; };
    Promise.all([
      driverMyJobs().then(setJobs).catch((e) => { onErr(e); setJobs((j) => j ?? []); }),
      driverRoutes().then(setRoutes).catch((e) => { onErr(e); setRoutes((r) => r ?? { today: todayIso(), routes: [] }); }),
      driverShift().then(setShift).catch(onErr),
    ]).then(() => setOffline(failures > 0));
    readQueue().then((q) => setQueued(q.length)).catch(() => {});
  }, []);
  usePolling(load, 15000);

  const toggleShift = async () => {
    setShiftBusy(true);
    try {
      const r = shift?.onShift ? await driverCheckOut() : await driverCheckIn();
      setShift({ ...shift, shift: r.shift, onShift: r.onShift });
      toast.show(r.onShift ? "Shift started — have a good one!" : `Shift ended · ${r.shift?.minutes ?? 0} min worked`, "success");
      refreshDriver();
    } catch (e: any) { toast.show(e.message || "Could not update shift", "error"); }
    finally { setShiftBusy(false); }
  };

  const syncNow = async () => {
    setSyncing(true);
    try {
      const r = await syncQueuedScans();
      setQueued(r.remaining);
      toast.show(r.synced ? `${r.synced} scan${r.synced === 1 ? "" : "s"} synced` : "Still offline — will retry", r.synced ? "success" : "error");
      if (r.synced) load();
    } finally { setSyncing(false); }
  };

  const verified = profile?.status === "verified";
  if (jobs === null || routes === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><BrandHeader greeting={`Hi ${(profile?.name || "Driver").split(" ")[0]}`} /><Loader /></View>;

  const today = routes.today || todayIso();
  const todayRoutes = routes.routes.filter((r) => r.deliveryDate === today && OPEN_ROUTE.includes(r.dispatchStage));
  const route = todayRoutes.find((r) => r.dispatchStage === "dispatched") || todayRoutes[0] || null;
  const activeJobs = jobs.filter((j) => ACTIVE.includes(j.status));
  const todayJobs = activeJobs.filter((j) => j.date === today);
  const job = !route ? (todayJobs.find((j) => ["en_route", "loading"].includes(j.status)) || todayJobs[0] || null) : null;
  const awaitingPayout = jobs.filter((j) => j.status === "completed" && ["awaiting_approval", "due", "held"].includes(j.payoutStatus)).reduce((s, j) => s + (j.driverEarnings || 0), 0);
  const stopsDone = route?.stopsDone ?? 0;
  const stopPct = route?.stopCount ? Math.round((100 * stopsDone) / route.stopCount) : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BrandHeader greeting={`Hi ${(profile?.name || "Driver").split(" ")[0]}`} sub={longDate(today)} right={<NotificationBell href="/(driver)/notifications" />} testID="driver-home-header" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {offline ? (
          <View style={styles.offline} testID="dash-offline">
            <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
            <Text style={styles.offlineText}>You&rsquo;re offline — showing your last synced work. Scans and updates will sync when you&rsquo;re back.</Text>
          </View>
        ) : null}
        {queued > 0 ? (
          <Pressable onPress={syncNow} style={styles.syncRow} accessibilityRole="button" testID="dash-sync">
            <Ionicons name="sync" size={18} color={colors.brand} />
            <Text style={styles.syncText}>{queued} offline scan{queued === 1 ? "" : "s"} waiting to sync</Text>
            <Text style={styles.syncAction}>{syncing ? "Syncing…" : "Sync now"}</Text>
          </Pressable>
        ) : null}

        {!verified ? (
          <Pressable onPress={() => router.push("/(driver)/documents")} style={styles.banner} accessibilityRole="button" testID="dash-verify-banner">
            <Ionicons name="shield-half" size={22} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <Text style={styles.bannerTitle}>{profile?.status === "rejected" ? "Application not approved" : profile?.status === "suspended" ? "Account suspended" : "Verification in progress"}</Text>
              <Text style={styles.bannerSub}>{profile?.verification?.allApproved ? "All documents approved — final check by the StreamVans team." : `${profile?.verification?.approved ?? 0} of ${profile?.verification?.requiredTotal ?? 7} documents approved · tap to upload`}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.accent} />
          </Pressable>
        ) : (
          <View style={[styles.shift, shift?.onShift ? styles.shiftOn : null]} testID="dash-shift">
            <View style={[styles.dot, { backgroundColor: shift?.onShift ? colors.success : colors.textMuted }]} />
            <Text style={styles.shiftTitle}>{shift?.onShift ? "On shift" : shift?.shift?.checkedOutAt ? "Shift finished" : "Off shift"}</Text>
            <View style={styles.vdiv} />
            <Text style={styles.shiftSub} numberOfLines={1}>{shift?.onShift ? `Since ${fmtTime(shift.shift.checkedInAt)}` : shift?.shift?.checkedOutAt ? `${shift.shift.minutes ?? 0} min today` : "Start when you're ready"}</Text>
            <Button small full={false} title={shift?.onShift ? "End shift" : "Start shift"} variant={shift?.onShift ? "outline" : "primary"} onPress={toggleShift} loading={shiftBusy} testID="dash-shift-toggle" />
          </View>
        )}

        {route ? (
          <Card testID="dash-route">
            <Text style={styles.cardLabel}>Today&rsquo;s route</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.routeTitle} numberOfLines={1}>{route.zoneName || route.areaCode || `Route ${route.partnerRouteId || ""}`}</Text>
                <Text style={styles.routeMeta}>{route.parcelCount} parcels · {route.stopCount} stops</Text>
              </View>
              <RoundStageBadge stage={route.dispatchStage} />
            </View>
            <Text style={styles.progText}>{stopsDone} of {route.stopCount} stops completed</Text>
            <View style={styles.track}><View style={[styles.fill, { width: `${stopPct}%` }]} /></View>
            {route.nextStop ? (
              <Pressable onPress={() => router.push(`/(driver)/route/${route.id}` as any)} style={styles.nextStop} accessibilityRole="button" testID="dash-next-stop">
                <Ionicons name="location" size={22} color={colors.accent} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.nextLabel}>Next stop</Text>
                  <Text style={styles.nextAddr} numberOfLines={1}>{[route.nextStop.address, route.nextStop.postcode].filter(Boolean).join(", ") || "Address on route"}</Text>
                  <Text style={styles.nextMeta}>{route.nextStop.parcels} parcel{route.nextStop.parcels === 1 ? "" : "s"}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
              </Pressable>
            ) : null}
            <Button title={route.dispatchStage === "dispatched" ? "Continue route" : "Open route"} onPress={() => router.push(`/(driver)/route/${route.id}` as any)} style={{ marginTop: spacing.md }} testID="dash-route-cta" />
          </Card>
        ) : job ? (
          <Card testID="dash-job">
            <Text style={styles.cardLabel}>Today&rsquo;s job</Text>
            <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.routeTitle} numberOfLines={1}>{job.jobType}</Text>
                <Text style={styles.routeMeta}>{job.pickupArea || "Pickup"} → {job.deliveryArea || "Drop-off"}{job.timeSlot ? ` · ${job.timeSlot}` : ""}</Text>
              </View>
              <Badge label={jobStatusMeta(job.status).label} color={jobStatusMeta(job.status).color} bg={jobStatusMeta(job.status).bg} />
            </View>
            <Text style={[styles.nextMeta, { marginTop: spacing.sm }]}>You earn {gbp(job.driverEarnings || job.acceptedAmount)}</Text>
            <Button title={job.status === "accepted" || job.status === "paid" ? "Start job" : "Continue job"} onPress={() => router.push(`/(driver)/job/${job.id}` as any)} style={{ marginTop: spacing.md }} testID="dash-job-cta" />
          </Card>
        ) : (
          <Card testID="dash-empty">
            <Text style={styles.cardLabel}>Today</Text>
            <Text style={styles.emptyTitle}>Nothing scheduled yet</Text>
            <Text style={styles.routeMeta}>{verified ? "Routes from the depot and jobs you win will appear here." : "Finish verification to receive routes and bid on jobs."}</Text>
          </Card>
        )}

        <View style={styles.grid}>
          <Pressable style={styles.cell} onPress={() => router.push("/(driver)/my-jobs")} accessibilityRole="button" testID="dash-kpi-jobs"><KPICard label="Active jobs" value={activeJobs.length} icon="cube-outline" color={colors.brandDark} bg={colors.surfaceSubtle} /></Pressable>
          <Pressable style={styles.cell} onPress={() => router.push("/(driver)/earnings")} accessibilityRole="button" testID="dash-kpi-payout"><KPICard label="Awaiting payout" value={gbp(awaitingPayout)} icon="cash-outline" color={colors.brandDark} bg={colors.surfaceSubtle} /></Pressable>
        </View>

        <Pressable onPress={() => router.push("/(driver)/jobs")} style={({ pressed }) => [styles.linkCard, pressed && { opacity: 0.9 }]} accessibilityRole="button" testID="dash-available-jobs">
          <View style={styles.linkIcon}><Ionicons name="bus-outline" size={22} color={colors.brand} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.linkTitle}>Available delivery jobs</Text>
            <Text style={styles.linkSub}>View suitable work</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>

        <Pressable onPress={() => router.push("/(driver)/routes")} style={styles.viewAll} hitSlop={8} accessibilityRole="link" testID="dash-all-routes">
          <Text style={styles.viewAllText}>View all routes</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.brand} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  offline: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md },
  offlineText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.text, lineHeight: 17 },
  syncRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.brandTint, borderRadius: radius.md, padding: spacing.md, minHeight: 44 },
  syncText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  syncAction: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  banner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.accentTint, borderRadius: radius.md, padding: spacing.md, minHeight: 64 },
  bannerTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  bannerSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  shift: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 60 },
  shiftOn: { backgroundColor: colors.successTint, borderColor: colors.successTint },
  dot: { width: 12, height: 12, borderRadius: 6 },
  shiftTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  vdiv: { width: 1, height: 20, backgroundColor: colors.borderStrong },
  shiftSub: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  cardLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  routeTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.brandDark, letterSpacing: -0.3 },
  routeMeta: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  progText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: spacing.md, marginBottom: 6 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSubtle, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.brand },
  nextStop: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider, minHeight: 56 },
  nextLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  nextAddr: { fontFamily: fonts.heading, fontSize: 16, color: colors.text, marginTop: 1 },
  nextMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  grid: { flexDirection: "row", gap: spacing.md },
  cell: { flex: 1 },
  linkCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 64 },
  linkIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  linkTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  linkSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  viewAll: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 2, minHeight: 44 },
  viewAllText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.brand },
});
