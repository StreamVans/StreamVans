import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Field, Input, KPICard, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { courierDispatch, courierDrivers, courierPatchRound } from "@/src/api/courier";
import { adminShifts } from "@/src/api/client";
import { fmtDate, todayIso } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const shift = (d: string, n: number) => { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/** Admin → Routes: dispatch board (awaiting driver → assigned → in progress → done) with assign/reassign. */
export default function DispatchBoard() {
  const toast = useToast();
  const [date, setDate] = useState(todayIso());
  const [board, setBoard] = useState<any>(null);
  const [shifts, setShifts] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [assign, setAssign] = useState<any | null>(null);
  const [drivers, setDrivers] = useState<any[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    courierDispatch(date).then(setBoard).catch(() => setBoard(null));
    adminShifts(date).then(setShifts).catch(() => setShifts(null));
  }, [date]);
  usePolling(load, 15000);

  const openAssign = async (r: any) => {
    setAssign(r); setReason(""); setDrivers(null);
    try { setDrivers(await courierDrivers()); } catch { setDrivers([]); }
  };
  const doAssign = async (driverId: string) => {
    if (!assign) return;
    setBusy(driverId || "none");
    try {
      await courierPatchRound(assign.id, { driverId, reason });
      toast.show(driverId ? "Route assigned — driver notified" : "Driver removed from route", "success");
      setAssign(null); load();
    } catch (e: any) { toast.show(e.message || "Could not assign", "error"); }
    finally { setBusy(""); }
  };

  if (!board) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Routes" /><Loader /></View>;

  const Section = ({ title, items, empty, tone }: { title: string; items: any[]; empty: string; tone?: string }) => (
    <>
      <Text style={styles.section}>{title} ({items.length})</Text>
      {items.length === 0 ? <Text style={styles.muted}>{empty}</Text> : items.map((r) => (
        <Pressable key={r.id} onPress={() => router.push(`/(admin)/courier/round/${r.id}` as any)} testID={`dispatch-round-${r.id}`}>
          <Card style={{ marginBottom: spacing.sm, ...(r.late ? { borderColor: colors.error, borderWidth: 1 } : {}) }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={[styles.area, tone ? { backgroundColor: tone } : null]}><Text style={styles.areaText}>{(r.areaCode || "RT").slice(0, 4)}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{r.partnerRouteId} <Text style={styles.muted}>· {r.partnerName}</Text></Text>
                <Text style={styles.sub}>{r.parcelCount} parcels · {r.stopCount} stops{r.zoneName ? ` · ${r.zoneName}` : ""}{r.deliveryDate !== date ? ` · ${fmtDate(r.deliveryDate)}` : ""}</Text>
                <Text style={styles.sub}>{r.driverName ? `🚚 ${r.driverName}` : "No driver yet"}{r.progress ? ` · ${r.progress.delivered}/${r.progress.total} delivered${r.progress.failed ? `, ${r.progress.failed} failed` : ""}` : ""}</Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 6 }}>
                <RoundStageBadge stage={r.dispatchStage} />
                {r.late ? <Badge label="Late" color={colors.error} bg={colors.errorTint} icon="time" /> : null}
              </View>
            </View>
            {["awaiting_driver", "driver_accepted"].includes(r.dispatchStage) ? (
              <Button small title={r.driverId ? "Reassign driver" : "Assign driver"} icon={r.driverId ? "swap-horizontal" : "person-add"} variant={r.driverId ? "outline" : "primary"} onPress={() => openAssign(r)} style={{ marginTop: spacing.sm }} testID={`assign-${r.id}`} />
            ) : null}
          </Card>
        </Pressable>
      ))}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Routes" subtitle="Dispatch board" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        <View style={styles.dateRow}>
          <Pressable onPress={() => setDate(shift(date, -1))} hitSlop={8} style={styles.dateBtn} testID="dispatch-prev"><Ionicons name="chevron-back" size={20} color={colors.brandDark} /></Pressable>
          <Pressable onPress={() => setDate(todayIso())} style={{ flex: 1, alignItems: "center" }} testID="dispatch-today">
            <Text style={styles.date}>{fmtDate(date)}{date === board.today ? " · Today" : ""}</Text>
            {date !== board.today ? <Text style={styles.sub}>Tap for today</Text> : null}
          </Pressable>
          <Pressable onPress={() => setDate(shift(date, 1))} hitSlop={8} style={styles.dateBtn} testID="dispatch-next"><Ionicons name="chevron-forward" size={20} color={colors.brandDark} /></Pressable>
        </View>

        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Need a driver" value={board.uncovered} icon="person-add" color={board.uncovered ? colors.error : colors.success} bg={board.uncovered ? colors.errorTint : colors.successTint} /></View>
          <View style={styles.cell}><KPICard label="In progress" value={board.active.length} icon="navigate" color={colors.accent} bg={colors.accentTint} /></View>
        </View>
        <View style={styles.grid}>
          <View style={styles.cell}><KPICard label="Drivers on shift" value={shifts ? shifts.working : board.availableDrivers.length} icon="people" color={colors.brand} bg={colors.brandTint} hint={shifts ? `${shifts.absent} not checked in · ${board.driverCount} verified` : `${board.driverCount} verified`} /></View>
          <View style={styles.cell}><KPICard label="Late / overdue" value={board.late.length} icon="time" color={board.late.length ? colors.error : colors.textSecondary} bg={board.late.length ? colors.errorTint : colors.surfaceSubtle} /></View>
        </View>

        {shifts && shifts.drivers.length > 0 ? (
          <Card style={{ marginBottom: spacing.md }} testID="dispatch-shifts">
            <Text style={[styles.section, { marginTop: 0 }]}>Driver attendance · {fmtDate(date)}</Text>
            {shifts.drivers.map((d: any) => (
              <View key={d.id} style={styles.shiftRow}>
                <Ionicons name={d.shift === "on" ? "radio-button-on" : d.shift === "finished" ? "checkmark-circle" : "ellipse-outline"} size={16} color={d.shift === "on" ? colors.success : d.shift === "finished" ? colors.textSecondary : colors.textMuted} />
                <Text style={styles.title}>{d.name}</Text>
                <Text style={[styles.sub, { flex: 1 }]}>{d.shift === "on" ? "on shift" : d.shift === "finished" ? "shift finished" : "not checked in"} · {d.routes} route(s)</Text>
                {d.online === false ? <Badge label="Offline" color={colors.textSecondary} bg={colors.surfaceSubtle} /> : null}
              </View>
            ))}
          </Card>
        ) : null}

        {board.awaiting.length + board.assigned.length + board.active.length + board.done.length === 0 ? (
          <EmptyState icon="git-network-outline" title="No routes for this day" subtitle="Build rounds from a batch in Parcels — they'll appear here for dispatch." action="Go to Parcels" onAction={() => router.push("/(admin)/parcels")} />
        ) : (
          <>
            <Section title="Awaiting driver" items={board.awaiting} empty="Every route has a driver." tone={colors.error} />
            <Section title="Assigned · not started" items={board.assigned} empty="—" tone={colors.brand} />
            <Section title="Out for delivery" items={board.active} empty="—" tone={colors.accent} />
            <Section title="Completed" items={board.done} empty="—" tone={colors.success} />
          </>
        )}
      </ScrollView>

      <Sheet visible={!!assign} onClose={() => setAssign(null)} title={assign?.driverId ? `Reassign ${assign?.partnerRouteId}` : `Assign ${assign?.partnerRouteId || "route"}`} testID="assign-sheet">
        {assign?.driverId ? <Text style={styles.muted}>Currently: {assign.driverName}. Reassignments are recorded in the audit trail.</Text> : null}
        <Field label="Reason / note (optional, kept in the audit log)">
          <Input value={reason} onChangeText={setReason} placeholder="e.g. Driver sick — swapped to Mike" testID="assign-reason" />
        </Field>
        {drivers === null ? <Loader /> : drivers.length === 0 ? <Text style={styles.muted}>No verified drivers yet — approve drivers in the Drivers tab.</Text> : drivers.map((d) => (
          <Pressable key={d.id} onPress={() => doAssign(d.id)} style={styles.driverRow} testID={`assign-driver-${d.id}`}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{d.name}</Text>
              <Text style={styles.sub}>{d.vehicleType || "Van"} · {d.routesToday ? `${d.routesToday} route(s) today` : "free today"}{d.available === false ? " · marked unavailable" : ""}</Text>
            </View>
            {busy === d.id ? <Loader /> : <Ionicons name={assign?.driverId === d.id ? "checkmark-circle" : "chevron-forward"} size={20} color={assign?.driverId === d.id ? colors.success : colors.textMuted} />}
          </Pressable>
        ))}
        {assign?.driverId ? <Button title="Remove driver (back to awaiting)" icon="person-remove" variant="ghost" onPress={() => doAssign("")} loading={busy === "none"} style={{ marginTop: spacing.sm }} testID="assign-remove" /> : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  dateRow: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.sm, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  dateBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  date: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  grid: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  cell: { flex: 1 },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.sm },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  area: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: "center", justifyContent: "center" },
  areaText: { fontFamily: fonts.heading, fontSize: 13, color: "#FFFFFF" },
  shiftRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 40 },
  driverRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 56 },
});
