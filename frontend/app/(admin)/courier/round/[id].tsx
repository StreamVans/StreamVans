import React, { useCallback, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Field, Input, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { ParcelStatusBadge, RouteProgress } from "@/src/components/courier/ParcelBits";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { courierDrivers, courierPatchRound, courierRound, courierRoundAddParcels, courierRoundEvents, courierRoundRemoveParcels, courierRoundStage } from "@/src/api/courier";
import { ROUND_STAGE, fmtDate, fmtDateTime, mapsUrl } from "@/src/utils/courier";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Admin → round detail: assign/reassign driver, stops & parcels, add/remove parcels, audit trail. */
export default function AdminRound() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [r, setR] = useState<any | null>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [assign, setAssign] = useState(false);
  const [drivers, setDrivers] = useState<any[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);

  const load = useCallback(() => {
    if (!id) return;
    courierRound(id).then(setR).catch(() => toast.show("Could not load route", "error"));
    courierRoundEvents(id).then(setEvents).catch(() => {});
  }, [id, toast]);
  usePolling(load, 20000);

  if (!r) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Route" back onBack={() => router.back()} /><Loader /></View>;
  const open = ["awaiting_driver", "driver_accepted"].includes(r.dispatchStage);

  const openAssign = async () => { setAssign(true); setReason(""); setDrivers(null); try { setDrivers(await courierDrivers()); } catch { setDrivers([]); } };
  const doAssign = async (driverId: string) => {
    setBusy(driverId || "none");
    try { setR(await courierPatchRound(r.id, { driverId, reason })); toast.show(driverId ? "Driver assigned & notified" : "Driver removed", "success"); setAssign(false); load(); }
    catch (e: any) { toast.show(e.message || "Could not assign", "error"); }
    finally { setBusy(""); }
  };
  const removeParcel = (p: any) => {
    confirmAction("Remove parcel", `Take ${p.barcode} off this route? It goes back to the sorted pool.`, async () => {
      try { await courierRoundRemoveParcels(r.id, [p.id]); load(); } catch (e: any) { toast.show(e.message, "error"); }
    }, "Remove");
  };
  const onScanAdd = async (code: string) => {
    try {
      const res = await courierRoundAddParcels(r.id, [code]);
      setScanStatus(res.added ? { code, tone: "ok", text: "Added to this route." } : { code, tone: "error", text: "Not added — must be a received/sorted parcel in the same batch." });
      if (res.added) load();
    } catch (e: any) { setScanStatus({ code, tone: "error", text: e.message || "Rejected" }); }
  };
  const setStage = async (stage: string) => {
    setBusy(stage);
    try { setR(await courierRoundStage(r.id, stage)); toast.show("Stage updated", "success"); load(); } catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={r.partnerRouteId || r.id} subtitle={`${r.partnerName} · ${fmtDate(r.deliveryDate)} · ${r.areaCode}${r.zoneName ? ` · ${r.zoneName}` : ""}`} back onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Card style={{ marginBottom: spacing.md }} testID="round-summary">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
            <Text style={styles.title}>{r.parcelCount} parcels · {r.stopCount} stops</Text>
            <Badge label={ROUND_STAGE[r.dispatchStage]?.label || r.dispatchStage} color={ROUND_STAGE[r.dispatchStage]?.color} bg={ROUND_STAGE[r.dispatchStage]?.bg} />
          </View>
          <RouteProgress progress={r.progress} />
          {r.late ? <Text style={styles.late}>⚠ Overdue — planned for {fmtDate(r.deliveryDate)}</Text> : null}
          <View style={styles.driverBox}>
            <Ionicons name="person-circle" size={34} color={r.driverId ? colors.brand : colors.textMuted} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{r.driverName || "No driver assigned"}</Text>
              <Text style={styles.sub}>{r.driver?.vehicleType || ""}{r.driver?.phone ? ` · ${r.driver.phone}` : ""}{r.assignedAt ? ` · assigned ${fmtDateTime(r.assignedAt)}` : ""}</Text>
            </View>
            {r.driver?.phone ? <Pressable onPress={() => Linking.openURL(`tel:${r.driver.phone}`)} hitSlop={8} testID="round-call-driver"><Ionicons name="call" size={20} color={colors.brand} /></Pressable> : null}
          </View>
          {open ? <Button title={r.driverId ? "Reassign driver" : "Assign driver"} icon={r.driverId ? "swap-horizontal" : "person-add"} onPress={openAssign} testID="round-assign" /> : null}
          {r.loadedCount ? <Text style={styles.sub}>{r.loadedCount}/{r.parcelCount} scanned onto the van by the driver</Text> : null}
          {r.dispatchStage === "returns_pending" ? <Button small title="Returns received — mark completed" icon="checkmark-done" variant="outline" onPress={() => setStage("completed")} loading={busy === "completed"} style={{ marginTop: spacing.sm }} testID="round-mark-complete" /> : null}
        </Card>

        {open ? (
          <Button title="Scan / add parcels to this route" icon="barcode" variant="outline" onPress={() => { setScanStatus(null); setScanOpen(true); }} style={{ marginBottom: spacing.md }} testID="round-add-scan" />
        ) : null}

        <Text style={styles.section}>Stops</Text>
        {r.stops.map((s: any) => (
          <Card key={s.seq} style={{ marginBottom: spacing.sm }} testID={`round-stop-${s.seq}`}>
            <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
              <View style={[styles.seq, s.done && { backgroundColor: colors.successTint }]}>{s.done ? <Ionicons name="checkmark" size={16} color={colors.success} /> : <Text style={styles.seqText}>{s.seq}</Text>}</View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{s.recipient || "Recipient"}</Text>
                <Text style={styles.sub}>{s.address} · {s.postcode}</Text>
                {s.phone ? <Text style={styles.sub}>{s.phone}</Text> : null}
              </View>
              <Pressable onPress={() => Linking.openURL(mapsUrl(s.address, s.postcode))} hitSlop={8}><Ionicons name="navigate-circle" size={26} color={colors.brand} /></Pressable>
            </View>
            {s.parcels.map((p: any) => (
              <Pressable key={p.id} onPress={() => router.push(`/(admin)/courier/parcel/${p.id}` as any)} style={styles.parcel} testID={`round-parcel-${p.id}`}>
                <Text style={styles.barcode}>{p.barcode}</Text>
                <ParcelStatusBadge status={p.status} />
                {p.loadedAt ? <Ionicons name="cube" size={14} color={colors.success} /> : null}
                <View style={{ flex: 1 }} />
                {open && p.status === "allocated" ? <Pressable onPress={() => removeParcel(p)} hitSlop={8} testID={`round-remove-${p.id}`}><Ionicons name="remove-circle" size={20} color={colors.error} /></Pressable> : null}
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </Pressable>
            ))}
          </Card>
        ))}

        <Text style={styles.section}>Audit trail</Text>
        <Card>
          {events.length === 0 ? <Text style={styles.sub}>No events yet.</Text> : events.map((e) => (
            <View key={e.id} style={styles.event}>
              <Ionicons name={e.kind === "assign" ? "person" : e.kind === "route" ? "navigate" : e.kind === "load" ? "cube" : "ellipse"} size={12} color={colors.brand} style={{ marginTop: 4 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.eventText}>{e.text}</Text>
                <Text style={styles.eventMeta}>{fmtDateTime(e.at)} · {e.by}</Text>
              </View>
            </View>
          ))}
        </Card>
      </ScrollView>

      <Sheet visible={assign} onClose={() => setAssign(false)} title={r.driverId ? "Reassign driver" : "Assign driver"} testID="round-assign-sheet">
        <Field label="Reason / note (kept in the audit log)"><Input value={reason} onChangeText={setReason} placeholder="Optional" testID="round-assign-reason" /></Field>
        {drivers === null ? <Loader /> : drivers.length === 0 ? <Text style={styles.sub}>No verified drivers available.</Text> : drivers.map((d) => (
          <Pressable key={d.id} onPress={() => doAssign(d.id)} style={styles.driverRow} testID={`round-driver-${d.id}`}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{d.name}</Text>
              <Text style={styles.sub}>{d.vehicleType || "Van"} · {d.routesToday ? `${d.routesToday} route(s) today` : "free today"}</Text>
            </View>
            {busy === d.id ? <Loader /> : <Ionicons name={r.driverId === d.id ? "checkmark-circle" : "chevron-forward"} size={20} color={r.driverId === d.id ? colors.success : colors.textMuted} />}
          </Pressable>
        ))}
        {r.driverId ? <Button title="Remove driver" icon="person-remove" variant="ghost" onPress={() => doAssign("")} loading={busy === "none"} style={{ marginTop: spacing.sm }} testID="round-remove-driver" /> : null}
      </Sheet>

      <BarcodeScanner visible={scanOpen} title={`Add parcels · ${r.partnerRouteId}`} hint="Scan received/sorted parcels from the same batch to add them to this route" continuous status={scanStatus} onDetected={onScanAdd} onClose={() => { setScanOpen(false); setScanStatus(null); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  late: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: spacing.sm },
  driverBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm, marginVertical: spacing.md },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.sm },
  seq: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.brandDark, alignItems: "center", justifyContent: "center" },
  seqText: { fontFamily: fonts.heading, fontSize: 13, color: "#FFFFFF" },
  parcel: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm, marginTop: 6, minHeight: 44 },
  barcode: { fontFamily: fonts.heading, fontSize: 13, color: colors.text },
  event: { flexDirection: "row", gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  eventText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  eventMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  driverRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 56 },
});
