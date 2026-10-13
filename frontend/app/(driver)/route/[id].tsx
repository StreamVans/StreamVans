import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { RouteProgress, StopCard } from "@/src/components/courier/ParcelBits";
import { PodSheet } from "@/src/components/courier/PodSheet";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { driverCompleteRound, driverRound, driverStartRound } from "@/src/api/courier";
import { readQueue, scanOrQueue, syncQueuedScans } from "@/src/utils/offlineScans";
import { ROUND_STAGE, fmtDate } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Driver route detail — start, scan-to-deliver, deliver/fail with POD, complete. */
export default function DriverRouteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [round, setRound] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [pod, setPod] = useState<{ parcel: any; mode: "deliver" | "fail"; verified?: boolean } | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);
  const [scanPurpose, setScanPurpose] = useState<"load" | "deliver">("deliver");
  const [queued, setQueued] = useState(0);

  const load = useCallback(() => {
    if (!id) return;
    // Replay any scans recorded while offline first, then refresh.
    syncQueuedScans(id)
      .then((r) => { setQueued(r.remaining); if (r.synced) toast.show(`${r.synced} offline scan(s) synced`, "success"); })
      .catch(() => {})
      .finally(() => {
        driverRound(id).then(setRound).catch(async () => {
          setQueued((await readQueue()).filter((x) => x.roundId === id).length);
          if (!round) toast.show("You're offline — showing nothing until the route loads once.", "error");
        });
      });
  }, [id, toast]); // eslint-disable-line react-hooks/exhaustive-deps
  usePolling(load, 20000);

  if (!round) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Route" variant="driver" back onBack={() => router.back()} /><Loader /></View>;

  const inProgress = round.dispatchStage === "dispatched";
  const finished = ["completed", "returns_pending"].includes(round.dispatchStage);
  const pending = round.stops.filter((s: any) => !s.done);
  const done = round.stops.filter((s: any) => s.done);

  const start = async () => {
    setBusy(true);
    try { setRound(await driverStartRound(round.id)); toast.show("Route started — safe driving!", "success"); }
    catch (e: any) { toast.show(e.message || "Could not start.", "error"); }
    finally { setBusy(false); }
  };
  const complete = async () => {
    setBusy(true);
    try { const r = await driverCompleteRound(round.id); setRound(r); toast.show(r.message || "Route complete", "success"); }
    catch (e: any) { toast.show(e.message || "Could not complete.", "error"); }
    finally { setBusy(false); }
  };

  const onScanToDeliver = (code: string) => {
    const t = code.trim().toUpperCase();
    const parcel = round.stops.flatMap((s: any) => s.parcels).find((p: any) => String(p.barcode || "").trim().toUpperCase() === t);
    if (!parcel) return setScanStatus({ code, tone: "error", text: "Not on this route — check the label or type it in." });
    if (!["allocated", "out_for_delivery"].includes(parcel.status)) return setScanStatus({ code, tone: "warn", text: `Already ${String(parcel.statusLabel || parcel.status).toLowerCase()}.` });
    setScanOpen(false);
    setScanStatus(null);
    setPod({ parcel, mode: "deliver", verified: true });
  };

  const onScanToLoad = async (code: string) => {
    try {
      const r = await scanOrQueue(round.id, code);
      const tone = r.result === "loaded" ? "ok" : r.result === "queued" ? "info" : r.result === "duplicate" ? "warn" : r.result === "done" ? "info" : "error";
      setScanStatus({ code, tone, text: r.message });
      if (r.result === "queued") setQueued((n) => n + 1);
      if (r.result === "loaded") load();
    } catch (e: any) {
      setScanStatus({ code, tone: "error", text: e.message || "Scan rejected." });
    }
  };

  const openScanner = (purpose: "load" | "deliver") => { setScanPurpose(purpose); setScanStatus(null); setScanOpen(true); };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={round.partnerRouteId || round.id} subtitle={`${round.areaCode}${round.zoneName ? ` · ${round.zoneName}` : ""}`} variant="driver" back onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <View style={styles.head} testID="route-header">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headSub}>{fmtDate(round.deliveryDate)} · {round.partnerName || "StreamVans"}{round.depot?.name ? ` · from ${round.depot.name}` : ""}</Text>
              <Text style={styles.headTitle}>{round.parcelCount} parcels · {round.stopCount} stops</Text>
            </View>
            <View style={styles.stagePill}><Text style={styles.stageText} testID="route-stage">{ROUND_STAGE[round.dispatchStage]?.label || round.dispatchStage}</Text></View>
          </View>
          <View style={styles.progressBox}><RouteProgress progress={round.progress} /></View>
          {!inProgress && !finished && (
            <>
              <View style={styles.loadRow} testID="route-load-count">
                <Ionicons name="cube" size={16} color={round.loadedCount >= round.parcelCount ? colors.success : "#FFFFFF"} />
                <Text style={styles.loadText}>{round.loadedCount || 0} of {round.parcelCount} parcels scanned onto the van{queued ? ` · ${queued} waiting to sync` : ""}</Text>
              </View>
              {queued ? <Button small title={`Sync ${queued} offline scan(s)`} icon="cloud-upload" variant="outline" onPress={load} testID="route-sync-offline" /> : null}
              <Button title="Scan parcels onto van" icon="barcode" variant="primary" onPress={() => openScanner("load")} testID="route-load-scan" />
              <Button title={round.loadedCount >= round.parcelCount ? "Start route" : "Start route anyway"} icon="play" variant={round.loadedCount >= round.parcelCount ? "success" : "outline"} onPress={start} loading={busy} testID="route-start" />
            </>
          )}
          {inProgress && (
            <>
              {round.progress.pending > 0 && (
                <Button title="Scan a parcel to deliver" icon="barcode" variant="primary" onPress={() => openScanner("deliver")} testID="route-scan" />
              )}
              <Button
                title={round.progress.pending ? `Complete route (${round.progress.pending} left)` : "Complete route"}
                icon="flag"
                variant="outline"
                disabled={round.progress.pending > 0}
                onPress={complete}
                loading={busy}
                style={{ marginTop: spacing.sm }}
                testID="route-complete"
              />
            </>
          )}
          {finished && (
            <View style={styles.finished} testID="route-finished">
              <Ionicons name={round.progress.failed ? "return-down-back" : "checkmark-done-circle"} size={18} color={round.progress.failed ? colors.warning : colors.success} />
              <Text style={styles.finishedText}>
                {round.progress.failed ? `Bring ${round.progress.failed} failed parcel(s) back to the depot for scanning.` : "All parcels delivered — great work!"}
              </Text>
            </View>
          )}
        </View>

        {pending.map((s: any) => (
          <StopCard key={s.seq} stop={s} active={inProgress} onDeliver={(p) => setPod({ parcel: p, mode: "deliver" })} onFail={(p) => setPod({ parcel: p, mode: "fail" })} />
        ))}
        {done.length > 0 && (
          <>
            <Text style={styles.section}>Completed stops ({done.length})</Text>
            {done.map((s: any) => <StopCard key={s.seq} stop={s} active={false} />)}
          </>
        )}
      </ScrollView>

      <PodSheet
        visible={!!pod}
        parcel={pod?.parcel || null}
        mode={pod?.mode || "deliver"}
        verified={pod?.verified}
        podTypes={round.podTypes || {}}
        failReasons={round.failReasons || {}}
        onClose={() => setPod(null)}
        onDone={() => { setPod(null); load(); }}
      />
      <BarcodeScanner
        visible={scanOpen}
        title={scanPurpose === "load" ? "Load parcels onto van" : "Scan parcel label"}
        hint={scanPurpose === "load" ? `Scan every parcel for route ${round.partnerRouteId || ""} before you leave the depot` : "Scan the barcode on the parcel you're about to hand over"}
        continuous
        status={scanStatus}
        onDetected={scanPurpose === "load" ? onScanToLoad : onScanToDeliver}
        onClose={() => { setScanOpen(false); setScanStatus(null); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { backgroundColor: colors.brandDark, borderRadius: radius.xl, padding: spacing.lg, marginBottom: spacing.lg, gap: spacing.md },
  loadRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  loadText: { fontFamily: fonts.medium, fontSize: 13, color: "#FFFFFF" },
  headSub: { fontFamily: fonts.regular, fontSize: 12, color: "rgba(255,255,255,0.7)" },
  headTitle: { fontFamily: fonts.heading, fontSize: 20, color: "#FFFFFF", marginTop: 2 },
  stagePill: { backgroundColor: "rgba(255,255,255,0.15)", borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  stageText: { fontFamily: fonts.semibold, fontSize: 11, color: "#FFFFFF" },
  progressBox: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md },
  finished: { flexDirection: "row", gap: spacing.sm, alignItems: "center", backgroundColor: "rgba(255,255,255,0.1)", borderRadius: radius.md, padding: spacing.md },
  finishedText: { fontFamily: fonts.medium, fontSize: 13, color: "#FFFFFF", flex: 1 },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.sm },
});
