import React, { useCallback, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { BrandHeader } from "@/src/components/BrandHeader";
import { Card, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { ReceiptRow } from "@/src/components/depot/ReceiptRow";
import { ReportProblemSheet } from "@/src/components/depot/ReportProblemSheet";
import { ResultCard, ScanCard } from "@/src/components/depot/ResultCard";
import { BayBoard } from "@/src/components/depot/BayBoard";
import { ExpectedList } from "@/src/components/depot/ExpectedList";
import { useAuth } from "@/src/context/AuthContext";
import { depotBays, depotHome, depotLookup, depotReportException, ReceiveException } from "@/src/api/depot";
import { isNetworkError, queueReceipt, readReceiptQueue, receiveOrQueue, sortOrQueue } from "@/src/utils/offlineReceipts";
import { fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Mode = "receive" | "sort";
const longDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** Parcel Receiving Staff → Scan (home). Two modes: Receive (scan → confirm → bay) and Sort (rapid scan → bay, live bay board). */
export default function DepotScanHome() {
  const { profile } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("receive");
  const [home, setHome] = useState<any | null>(null);
  const [bays, setBays] = useState<any | null>(null);
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);
  const [card, setCard] = useState<ScanCard | null>(null);
  const [lastBay, setLastBay] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(false);
  const reopen = useRef<any>(null);

  const load = useCallback(() => {
    depotHome().then((h) => { setHome(h); setOffline(false); }).catch((e) => { if (isNetworkError(e)) setOffline(true); });
    depotBays().then(setBays).catch(() => {});
    readReceiptQueue().then((q) => setQueued(q.length)).catch(() => {});
  }, []);
  usePolling(load, 20000);

  const startScan = () => { if (reopen.current) clearTimeout(reopen.current); setScanStatus(null); setOpen(true); };
  const switchMode = (m: Mode) => { setMode(m); setCard(null); setScanStatus(null); setLastBay(undefined); };

  // ---- Receive mode: look up first, then confirm ----
  const lookupForReceive = async (code: string) => {
    setOpen(false);
    setCard({ kind: "loading", code });
    setBusy(true);
    try {
      const r = await depotLookup(code);
      setCard({ kind: r.canReceive ? "ready" : "issue", code: code.toUpperCase(), data: r });
    } catch (e: any) {
      if (isNetworkError(e)) {
        const n = await queueReceipt(code);
        setQueued(n);
        setCard({ kind: "queued", code: code.toUpperCase(), n });
      } else setCard({ kind: "issue", code: code.toUpperCase(), data: { result: "error", message: e.message || "Lookup failed" } });
    } finally { setBusy(false); }
  };

  const confirm = async (exception?: ReceiveException | null) => {
    if (!card) return;
    setBusy(true);
    try {
      const r = await receiveOrQueue(card.code, exception);
      if (r.result === "queued") { setQueued(r.queued); setCard({ kind: "queued", code: card.code, n: r.queued }); }
      else if (r.result === "received") {
        setCard({ kind: "done", code: card.code, data: r });
        setScanStatus({ code: card.code, tone: "ok", text: `Received · Bay: ${r.parcel?.sortingBay || r.parcel?.areaCode || "—"} · ${fmtTime(r.receipt?.at)}` });
        load();
        if (Platform.OS !== "web") reopen.current = setTimeout(() => setOpen(true), 1400);
      } else setCard({ kind: "issue", code: card.code, data: r });
    } catch (e: any) { toast.show(e.message || "Could not record receipt", "error"); }
    finally { setBusy(false); setReport(false); }
  };

  // ---- Sort mode: scan → bay immediately; scanner stays open for the next parcel ----
  const sortNow = async (code: string) => {
    const upper = code.toUpperCase();
    setCard({ kind: "loading", code: upper });
    try {
      const r = await sortOrQueue(code);
      if (r.result === "queued") {
        setQueued(r.queued);
        setCard({ kind: "queued", code: upper, n: r.queued });
        setScanStatus({ code: upper, tone: "warn", text: "Saved offline — bay confirmed when back online" });
      } else if (r.result === "sorted" || r.result === "received_sorted") {
        setCard({ kind: "sorted", code: upper, data: r });
        setLastBay(r.bay?.id ?? null);
        setScanStatus({ code: upper, tone: "ok", text: `→ ${r.bay?.name || "bay"}${r.result === "received_sorted" ? " · received & sorted" : ""}` });
        load();
      } else {
        setCard({ kind: "issue", code: upper, data: r });
        setScanStatus({ code: upper, tone: r.result === "already_sorted" ? "warn" : "error", text: r.message || "Could not sort" });
      }
    } catch (e: any) {
      setCard({ kind: "issue", code: upper, data: { result: "error", message: e.message || "Sort failed" } });
      setScanStatus({ code: upper, tone: "error", text: e.message || "Sort failed" });
    }
  };

  const onDetected = (code: string) => { if (mode === "sort") sortNow(code); else lookupForReceive(code); };

  const submitReport = async (type: string, note: string, alsoReceive: boolean, photo: string | null) => {
    if (alsoReceive) { await confirm({ type, note, photo }); return; }
    setBusy(true);
    try {
      const r = await depotReportException(type, note, card?.code || "", photo);
      toast.show(r.message || "Reported", "success");
      setReport(false);
      setCard(null);
      load();
    } catch (e: any) { toast.show(e.message || "Could not send report", "error"); }
    finally { setBusy(false); }
  };

  const first = (home?.staff?.name || profile?.name || "there").split(" ")[0];
  const depotName = home?.depot?.name || profile?.depotName || "your depot";
  const date = home?.date || new Date().toISOString().slice(0, 10);
  const isSort = mode === "sort";

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BrandHeader
        greeting={`Hi ${first}`}
        sub={`${depotName} · ${longDate(date)}`}
        right={<Pressable onPress={() => router.push("/(depot)/account" as any)} hitSlop={8} style={styles.acct} accessibilityRole="button" accessibilityLabel="Account" testID="depot-account-btn"><Ionicons name="person-circle-outline" size={28} color={colors.brandDark} /></Pressable>}
        testID="depot-home-header"
      />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {offline ? (
          <View style={styles.offline} testID="depot-offline">
            <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
            <Text style={styles.offlineText}>You&rsquo;re offline. Scans are saved on this device and sync when you&rsquo;re back — they show as &ldquo;queued&rdquo; until confirmed.</Text>
          </View>
        ) : null}
        {queued > 0 ? (
          <Pressable onPress={() => router.push("/(depot)/received" as any)} style={styles.queuedRow} accessibilityRole="button" testID="depot-queued">
            <Ionicons name="cloud-upload-outline" size={18} color={colors.warning} />
            <Text style={styles.queuedText}>{queued} queued scan{queued === 1 ? "" : "s"} waiting to sync</Text>
            <Text style={styles.queuedAction}>View</Text>
          </Pressable>
        ) : null}

        <Segmented<Mode> options={[{ key: "receive", label: "Receive" }, { key: "sort", label: "Sort" }]} value={mode} onChange={switchMode} testID="depot-mode" />

        <Pressable onPress={startScan} style={({ pressed }) => [styles.scanBtn, isSort && styles.scanBtnSort, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel={isSort ? "Scan and sort parcel" : "Scan and receive parcel"} testID="depot-scan">
          <Ionicons name={isSort ? "git-branch" : "barcode"} size={44} color={colors.onBrand} />
          <Text style={styles.scanTitle}>{isSort ? "Scan & Sort Parcel" : "Scan & Receive Parcel"}</Text>
          <Text style={styles.scanSub}>{isSort ? "Keep scanning — each parcel shows its bay instantly (receives it too if needed)" : `Camera or type the barcode · confirms receipt at ${depotName}`}</Text>
        </Pressable>

        <View style={styles.kpis}>
          <View style={styles.kpi} testID="depot-kpi-me">
            <Text style={styles.kpiLabel}>{isSort ? "Sorted by me" : "Received by me"}</Text>
            <Text style={styles.kpiValue}>{home ? (isSort ? home.sortedByMe : home.receivedByMe) : "—"}</Text>
            <Text style={styles.kpiHint}>today</Text>
          </View>
          <View style={styles.kpi} testID="depot-kpi-depot">
            <Text style={styles.kpiLabel}>Depot total</Text>
            <Text style={styles.kpiValue}>{home ? (isSort ? home.sortedTotal : home.depotTotal) : "—"}</Text>
            <Text style={styles.kpiHint}>{isSort ? `${bays?.awaitingTotal ?? 0} awaiting sort` : home?.exceptions ? `${home.exceptions} exception${home.exceptions === 1 ? "" : "s"}` : "no exceptions"}</Text>
          </View>
        </View>

        {card ? <ResultCard card={card} depotName={depotName} busy={busy} onConfirm={() => confirm(null)} onReport={() => setReport(true)} onNext={startScan} onDismiss={() => setCard(null)} /> : null}

        {isSort ? <BayBoard data={bays} highlightBayId={lastBay} /> : <ExpectedList data={home?.expected ?? null} />}

        {!isSort ? (
          <Card testID="depot-recent">
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs }}>
              <Text style={styles.section}>Recent receiving activity</Text>
              <Pressable onPress={() => router.push("/(depot)/received" as any)} hitSlop={8} accessibilityRole="link" testID="depot-see-all"><Text style={styles.link}>See all</Text></Pressable>
            </View>
            {!home ? <Text style={styles.empty}>Loading…</Text>
              : home.recent.length === 0 ? <Text style={styles.empty}>Nothing received yet today. Scan the first parcel to get going.</Text>
                : home.recent.map((r: any, i: number) => <ReceiptRow key={r.id} receipt={r} last={i === home.recent.length - 1} testID={`recent-${r.id}`} />)}
          </Card>
        ) : null}

        <Pressable onPress={() => { setCard(null); setReport(true); }} style={styles.problemLink} accessibilityRole="button" testID="depot-report-nobarcode">
          <Ionicons name="flag-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.problemText}>Report a problem without a barcode (unreadable label)</Text>
        </Pressable>
      </ScrollView>

      <BarcodeScanner
        visible={open}
        title={isSort ? "Scan & sort" : "Scan & receive"}
        hint={isSort ? `Sorting at ${depotName} — the bay appears below after each scan` : `Receiving at ${depotName} — one parcel at a time`}
        continuous={isSort}
        status={scanStatus}
        onDetected={onDetected}
        onClose={() => setOpen(false)}
      />
      <ReportProblemSheet visible={report} barcode={card?.code || ""} canReceive={card?.kind === "ready"} busy={busy} onClose={() => setReport(false)} onSubmit={submitReport} />
    </View>
  );
}

const styles = StyleSheet.create({
  acct: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  offline: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md },
  offlineText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.text, lineHeight: 17 },
  queuedRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md, minHeight: 44 },
  queuedText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  queuedAction: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  scanBtn: { backgroundColor: colors.brand, borderRadius: radius.xl, padding: spacing.xl, alignItems: "center", gap: spacing.sm, minHeight: 168, justifyContent: "center" },
  scanBtnSort: { backgroundColor: colors.brandDark },
  scanTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.onBrand, textAlign: "center" },
  scanSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.onBrand, opacity: 0.85, textAlign: "center" },
  kpis: { flexDirection: "row", gap: spacing.md },
  kpi: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  kpiLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  kpiValue: { fontFamily: fonts.display, fontSize: 30, color: colors.brandDark, marginTop: 2 },
  kpiHint: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, paddingVertical: spacing.sm },
  problemLink: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44 },
  problemText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary },
});
