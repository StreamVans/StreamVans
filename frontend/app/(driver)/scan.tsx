import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { ParcelStatusBadge, RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { PodSheet } from "@/src/components/courier/PodSheet";
import { driverRoundScan, driverScanLookup } from "@/src/api/courier";
import { fmtDate, fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Driver → Scan Parcels: one scanner that finds the parcel across your routes and offers the right action. */
export default function DriverScan() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<ScanStatus>(null);
  const [hit, setHit] = useState<any | null>(null);
  const [history, setHistory] = useState<{ code: string; ok: boolean; text: string; at: number }[]>([]);
  const [pod, setPod] = useState<{ parcel: any; mode: "deliver" | "fail" } | null>(null);
  const [busy, setBusy] = useState(false);

  const onDetected = async (code: string) => {
    try {
      const r = await driverScanLookup(code);
      setHit(r);
      setStatus({ code, tone: r.actions.length ? "ok" : "info", text: `${r.parcel.recipient || "Parcel"} · ${r.parcel.postcode || ""} · ${r.parcel.statusLabel}` });
      setHistory((h) => [{ code: code.toUpperCase(), ok: true, text: r.parcel.statusLabel, at: Date.now() }, ...h].slice(0, 10));
      setOpen(false);
    } catch (e: any) {
      setStatus({ code, tone: "error", text: e.message || "Not found" });
      setHistory((h) => [{ code: code.toUpperCase(), ok: false, text: e.message || "Not found", at: Date.now() }, ...h].slice(0, 10));
    }
  };

  const markLoaded = async () => {
    if (!hit) return;
    setBusy(true);
    try {
      const r = await driverRoundScan(hit.round.id, hit.parcel.barcode);
      toast.show(r.message, r.result === "loaded" ? "success" : "info");
      const again = await driverScanLookup(hit.parcel.barcode);
      setHit(again);
    } catch (e: any) { toast.show(e.message || "Could not record scan", "error"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Scan Parcels" subtitle="Load, deliver or check any parcel on your routes" variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Pressable onPress={() => { setStatus(null); setOpen(true); }} style={styles.scanBtn} testID="scan-open">
          <Ionicons name="barcode" size={40} color="#FFFFFF" />
          <Text style={styles.scanTitle}>Scan a parcel</Text>
          <Text style={styles.scanSub}>Camera or type the barcode · works for every route assigned to you</Text>
        </Pressable>

        {hit ? (
          <Card style={{ marginTop: spacing.lg }} testID="scan-result">
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
              <Text style={styles.barcode}>{hit.parcel.barcode}</Text>
              <ParcelStatusBadge status={hit.parcel.status} />
              {hit.parcel.loadedAt ? <Text style={styles.loaded}>on van {fmtTime(hit.parcel.loadedAt)}</Text> : null}
            </View>
            <Text style={styles.recipient}>{hit.parcel.recipient || "Recipient"}</Text>
            <Text style={styles.address}>{hit.parcel.address} · <Text style={{ fontFamily: fonts.heading, color: colors.brandDark }}>{hit.parcel.postcode}</Text></Text>
            {hit.parcel.notes ? <Text style={styles.note}>📝 {hit.parcel.notes}</Text> : null}

            <Pressable onPress={() => router.push(`/(driver)/route/${hit.round.id}` as any)} style={styles.routeRow} testID="scan-open-route">
              <Ionicons name="map" size={16} color={colors.brand} />
              <Text style={styles.routeText}>Route {hit.round.partnerRouteId} · {hit.round.areaCode} · {fmtDate(hit.round.deliveryDate)}</Text>
              <RoundStageBadge stage={hit.round.dispatchStage} />
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>

            {hit.actions.includes("load") ? (
              <Button title="Confirm loaded on van" icon="cube" variant="primary" onPress={markLoaded} loading={busy} style={{ marginTop: spacing.md }} testID="scan-load" />
            ) : null}
            {hit.actions.includes("deliver") ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                <View style={{ flex: 1 }}><Button title="Deliver" icon="checkmark-circle" variant="success" onPress={() => setPod({ parcel: hit.parcel, mode: "deliver" })} testID="scan-deliver" /></View>
                <View style={{ flex: 1 }}><Button title="Failed" icon="close-circle" variant="danger" onPress={() => setPod({ parcel: hit.parcel, mode: "fail" })} testID="scan-fail" /></View>
              </View>
            ) : null}
            {hit.actions.length === 0 ? (
              <Text style={styles.hintBox}>
                {hit.round.dispatchStage === "driver_accepted" && hit.parcel.loadedAt ? "Loaded. Start the route to begin deliveries." :
                  hit.round.dispatchStage === "awaiting_driver" ? "This route hasn't been assigned to you yet." :
                    ["completed", "returns_pending"].includes(hit.round.dispatchStage) ? "This route is finished." :
                      `Nothing to do — parcel is ${String(hit.parcel.statusLabel).toLowerCase()}.`}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {history.length > 0 ? (
          <Card style={{ marginTop: spacing.md }}>
            <Text style={styles.section}>Recent scans</Text>
            {history.map((h, i) => (
              <View key={`${h.code}-${h.at}`} style={[styles.hist, i === history.length - 1 && { borderBottomWidth: 0 }]} testID={`scan-history-${i}`}>
                <Ionicons name={h.ok ? "checkmark-circle" : "close-circle"} size={16} color={h.ok ? colors.success : colors.error} />
                <Text style={styles.histCode}>{h.code}</Text>
                <Text style={styles.histText} numberOfLines={1}>{h.text}</Text>
                <Text style={styles.histAt}>{fmtTime(new Date(h.at).toISOString())}</Text>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>

      <BarcodeScanner visible={open} title="Scan parcel" hint="Any parcel on your routes — we'll show what to do next" continuous status={status} onDetected={onDetected} onClose={() => { setOpen(false); setStatus(null); }} />
      {hit ? (
        <PodSheet
          visible={!!pod}
          parcel={pod?.parcel || null}
          mode={pod?.mode || "deliver"}
          verified
          podTypes={hit.podTypes || {}}
          failReasons={hit.failReasons || {}}
          onClose={() => setPod(null)}
          onDone={() => { setPod(null); driverScanLookup(hit.parcel.barcode).then(setHit).catch(() => setHit(null)); }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scanBtn: { backgroundColor: colors.accent, borderRadius: radius.xl, padding: spacing.xl, alignItems: "center", gap: spacing.sm, minHeight: 160, justifyContent: "center" },
  scanTitle: { fontFamily: fonts.display, fontSize: 22, color: "#FFFFFF" },
  scanSub: { fontFamily: fonts.regular, fontSize: 13, color: "rgba(255,255,255,0.85)", textAlign: "center" },
  barcode: { fontFamily: fonts.heading, fontSize: 16, color: colors.text, letterSpacing: 0.4 },
  loaded: { fontFamily: fonts.medium, fontSize: 11, color: colors.success },
  recipient: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginTop: spacing.sm },
  address: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm },
  routeText: { fontFamily: fonts.medium, fontSize: 12, color: colors.text, flex: 1 },
  hintBox: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: spacing.md, backgroundColor: colors.surfaceSubtle, borderRadius: radius.md, padding: spacing.md },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: spacing.xs },
  hist: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.divider },
  histCode: { fontFamily: fonts.heading, fontSize: 13, color: colors.text },
  histText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, flex: 1 },
  histAt: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
});
