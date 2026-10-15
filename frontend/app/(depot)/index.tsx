import React, { useCallback, useRef, useState } from "react";
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { BrandHeader } from "@/src/components/BrandHeader";
import { Badge, Button, Card } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { ReceiptRow } from "@/src/components/depot/ReceiptRow";
import { ReportProblemSheet } from "@/src/components/depot/ReportProblemSheet";
import { useAuth } from "@/src/context/AuthContext";
import { depotHome, depotLookup, depotReportException } from "@/src/api/depot";
import { isNetworkError, queueReceipt, readReceiptQueue, receiveOrQueue } from "@/src/utils/offlineReceipts";
import { fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Card_ =
  | { kind: "loading"; code: string }
  | { kind: "ready"; code: string; data: any }        // lookup ok → confirm receipt
  | { kind: "done"; code: string; data: any }         // receipt recorded
  | { kind: "issue"; code: string; data: any }        // already received / unknown / other depot / not receivable
  | { kind: "queued"; code: string; n: number };

const longDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const ISSUE: Record<string, { title: string; color: string; bg: string; icon: string }> = {
  already_received: { title: "Already received", color: colors.warning, bg: colors.warningTint, icon: "copy" },
  unknown: { title: "Unknown barcode", color: colors.error, bg: colors.errorTint, icon: "help-circle" },
  other_depot: { title: "Belongs to another depot", color: colors.error, bg: colors.errorTint, icon: "swap-horizontal" },
  not_receivable: { title: "Can't be received", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  error: { title: "Something went wrong", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
};

/** Parcel Receiving Staff → Scan (home): who/where/when, one big scan action, today's counts and recent activity. */
export default function DepotScanHome() {
  const { profile } = useAuth();
  const toast = useToast();
  const [home, setHome] = useState<any | null>(null);
  const [offline, setOffline] = useState(false);
  const [queued, setQueued] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);
  const [card, setCard] = useState<Card_ | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(false);
  const reopen = useRef<any>(null);

  const load = useCallback(() => {
    depotHome().then((h) => { setHome(h); setOffline(false); }).catch((e) => { if (isNetworkError(e)) setOffline(true); setHome((h: any) => h ?? null); });
    readReceiptQueue().then((q) => setQueued(q.length)).catch(() => {});
  }, []);
  usePolling(load, 20000);

  const startScan = () => { if (reopen.current) clearTimeout(reopen.current); setScanStatus(null); setOpen(true); };

  const onDetected = async (code: string) => {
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

  const confirm = async (exception?: { type: string; note: string } | null) => {
    if (!card) return;
    setBusy(true);
    try {
      const r = await receiveOrQueue(card.code, exception);
      if (r.result === "queued") { setQueued(r.queued); setCard({ kind: "queued", code: card.code, n: r.queued }); }
      else if (r.result === "received") {
        setCard({ kind: "done", code: card.code, data: r });
        setScanStatus({ code: card.code, tone: "ok", text: `Received · Bay: ${r.parcel?.sortingBay || r.parcel?.areaCode || "—"} · ${fmtTime(r.receipt?.at)}` });
        load();
        // Back to scanning quickly on a device; on web the staff taps "Scan next".
        if (Platform.OS !== "web") reopen.current = setTimeout(() => setOpen(true), 1400);
      } else setCard({ kind: "issue", code: card.code, data: r });
    } catch (e: any) { toast.show(e.message || "Could not record receipt", "error"); }
    finally { setBusy(false); setReport(false); }
  };

  const submitReport = async (type: string, note: string, alsoReceive: boolean) => {
    if (alsoReceive) { await confirm({ type, note }); return; }
    setBusy(true);
    try {
      const r = await depotReportException(type, note, card?.code || "");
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

        <Pressable onPress={startScan} style={({ pressed }) => [styles.scanBtn, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Scan and receive parcel" testID="depot-scan">
          <Ionicons name="barcode" size={44} color={colors.onBrand} />
          <Text style={styles.scanTitle}>Scan &amp; Receive Parcel</Text>
          <Text style={styles.scanSub}>Camera or type the barcode · confirms receipt at {depotName}</Text>
        </Pressable>

        <View style={styles.kpis}>
          <View style={styles.kpi} testID="depot-kpi-me">
            <Text style={styles.kpiLabel}>Received by me</Text>
            <Text style={styles.kpiValue}>{home?.receivedByMe ?? "—"}</Text>
            <Text style={styles.kpiHint}>today</Text>
          </View>
          <View style={styles.kpi} testID="depot-kpi-depot">
            <Text style={styles.kpiLabel}>Depot total</Text>
            <Text style={styles.kpiValue}>{home?.depotTotal ?? "—"}</Text>
            <Text style={styles.kpiHint}>{home?.exceptions ? `${home.exceptions} exception${home.exceptions === 1 ? "" : "s"}` : "no exceptions"}</Text>
          </View>
        </View>

        {card ? <ResultCard card={card} depotName={depotName} busy={busy} onConfirm={() => confirm(null)} onReport={() => setReport(true)} onNext={startScan} onDismiss={() => setCard(null)} /> : null}

        <Card testID="depot-recent">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs }}>
            <Text style={styles.section}>Recent receiving activity</Text>
            <Pressable onPress={() => router.push("/(depot)/received" as any)} hitSlop={8} accessibilityRole="link" testID="depot-see-all"><Text style={styles.link}>See all</Text></Pressable>
          </View>
          {!home ? <Text style={styles.empty}>Loading…</Text>
            : home.recent.length === 0 ? <Text style={styles.empty}>Nothing received yet today. Scan the first parcel to get going.</Text>
              : home.recent.map((r: any, i: number) => <ReceiptRow key={r.id} receipt={r} last={i === home.recent.length - 1} testID={`recent-${r.id}`} />)}
        </Card>

        <Pressable onPress={() => { setCard(null); setReport(true); }} style={styles.problemLink} accessibilityRole="button" testID="depot-report-nobarcode">
          <Ionicons name="flag-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.problemText}>Report a problem without a barcode (unreadable label)</Text>
        </Pressable>
      </ScrollView>

      <BarcodeScanner visible={open} title="Scan & receive" hint={`Receiving at ${depotName} — one parcel at a time`} continuous={false} status={scanStatus} onDetected={onDetected} onClose={() => setOpen(false)} />
      <ReportProblemSheet visible={report} barcode={card?.code || ""} canReceive={card?.kind === "ready"} busy={busy} onClose={() => setReport(false)} onSubmit={submitReport} />
    </View>
  );
}

function ResultCard({ card, depotName, busy, onConfirm, onReport, onNext, onDismiss }: { card: Card_; depotName: string; busy: boolean; onConfirm: () => void; onReport: () => void; onNext: () => void; onDismiss: () => void }) {
  if (card.kind === "loading") {
    return <Card testID="depot-result"><Text style={styles.code}>{card.code.toUpperCase()}</Text><Text style={styles.muted}>Checking the manifest…</Text></Card>;
  }
  if (card.kind === "queued") {
    return (
      <Card style={{ borderWidth: 1, borderColor: colors.warning }} testID="depot-result">
        <View style={styles.resultTop}><Ionicons name="cloud-upload-outline" size={24} color={colors.warning} /><Text style={[styles.resultTitle, { color: colors.warning }]}>Saved offline</Text></View>
        <Text style={styles.code}>{card.code}</Text>
        <Text style={styles.muted}>{card.n} scan{card.n === 1 ? "" : "s"} queued on this device. It will be confirmed when you&rsquo;re back online and won&rsquo;t be counted twice.</Text>
        <Button title="Scan next parcel" icon="barcode" onPress={onNext} style={{ marginTop: spacing.md }} testID="result-next" />
      </Card>
    );
  }
  const p = card.data?.parcel;
  if (card.kind === "ready") {
    return (
      <Card style={{ borderWidth: 1, borderColor: colors.brand }} testID="depot-result">
        <View style={styles.resultTop}><Ionicons name="cube" size={24} color={colors.brand} /><Text style={styles.resultTitle}>Ready to receive</Text><Badge label={p?.statusLabel || "Expected"} /></View>
        <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
        <ParcelFacts p={p} />
        <Button title={`Confirm receipt at ${depotName}`} icon="checkmark-circle" variant="success" onPress={onConfirm} loading={busy} style={{ marginTop: spacing.md }} testID="result-confirm" />
        <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
          <View style={{ flex: 1 }}><Button title="Report issue" icon="flag-outline" variant="outline" onPress={onReport} disabled={busy} testID="result-report" /></View>
          <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={onDismiss} disabled={busy} testID="result-cancel" /></View>
        </View>
      </Card>
    );
  }
  if (card.kind === "done") {
    return (
      <Card style={{ backgroundColor: colors.successTint }} testID="depot-result">
        <View style={styles.resultTop}><Ionicons name="checkmark-circle" size={28} color={colors.success} /><Text style={[styles.resultTitle, { color: colors.success }]}>Received ✓</Text></View>
        <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
        <Text style={styles.bay} testID="result-bay">Sorting bay: {p?.sortingBay || p?.areaCode || "—"}</Text>
        <Text style={styles.muted}>{depotName} · {fmtTime(card.data?.receipt?.at)} · recorded by you{card.data?.receipt?.exception ? ` · ⚠ ${card.data.receipt.exception.label}` : ""}</Text>
        <Button title="Scan next parcel" icon="barcode" onPress={onNext} style={{ marginTop: spacing.md }} testID="result-next" />
      </Card>
    );
  }
  const d = card.data || {};
  const meta = ISSUE[d.result] || ISSUE.error;
  return (
    <Card style={{ borderWidth: 1, borderColor: meta.color }} testID="depot-result">
      <View style={styles.resultTop}><Ionicons name={meta.icon as any} size={24} color={meta.color} /><Text style={[styles.resultTitle, { color: meta.color }]} testID="result-issue">{meta.title}</Text></View>
      <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
      <Text style={styles.muted}>{d.message}</Text>
      {d.result === "already_received" && d.originalAt ? <Text style={styles.original} testID="result-original">Original receipt · {fmtTime(d.originalAt)} · {d.originalBy || "depot team"}</Text> : null}
      {p ? <ParcelFacts p={p} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}><Button title="Scan next parcel" icon="barcode" onPress={onNext} testID="result-next" /></View>
        {d.result !== "already_received" ? <View style={{ flex: 1 }}><Button title="Report" icon="flag-outline" variant="outline" onPress={onReport} testID="result-report" /></View> : null}
      </View>
    </Card>
  );
}

function ParcelFacts({ p }: { p: any }) {
  if (!p) return null;
  return (
    <View style={styles.facts} testID="result-facts">
      <Fact label="Partner" value={p.partnerName || "—"} />
      <Fact label="Batch" value={p.batchReference || "—"} />
      <Fact label="Postcode" value={p.postcode || "—"} strong />
      <Fact label="Sorting bay" value={p.sortingBay || p.areaCode || "—"} strong />
    </View>
  );
}

function Fact({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ width: "48%" }}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.factValue, strong && { fontFamily: fonts.display, color: colors.brandDark }]} numberOfLines={2}>{value}</Text>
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
  resultTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs },
  resultTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, flex: 1 },
  code: { fontFamily: fonts.display, fontSize: 22, color: colors.text, letterSpacing: 0.6 },
  bay: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, marginTop: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  original: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, marginTop: spacing.sm },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md },
  factLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  factValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 1 },
});
