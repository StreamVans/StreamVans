import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Button, Card } from "@/src/components/ui";
import { fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

export type ScanCard =
  | { kind: "loading"; code: string }
  | { kind: "ready"; code: string; data: any }        // lookup ok → confirm receipt
  | { kind: "done"; code: string; data: any }         // receipt recorded
  | { kind: "sorted"; code: string; data: any }       // sort scan recorded (bay shown)
  | { kind: "issue"; code: string; data: any }        // already received / unknown / other depot / not receivable / already sorted
  | { kind: "queued"; code: string; n: number };

const ISSUE: Record<string, { title: string; color: string; bg: string; icon: string }> = {
  already_received: { title: "Already received", color: colors.warning, bg: colors.warningTint, icon: "copy" },
  already_sorted: { title: "Already sorted", color: colors.warning, bg: colors.warningTint, icon: "copy" },
  unknown: { title: "Unknown barcode", color: colors.error, bg: colors.errorTint, icon: "help-circle" },
  other_depot: { title: "Belongs to another depot", color: colors.error, bg: colors.errorTint, icon: "swap-horizontal" },
  not_receivable: { title: "Can't be received", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  not_sortable: { title: "Can't be sorted", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  error: { title: "Something went wrong", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
};

/** The outcome of the last scan — confirm step, success, exception or offline-queued. */
export function ResultCard({ card, depotName, busy, onConfirm, onReport, onNext, onDismiss }: {
  card: ScanCard; depotName: string; busy: boolean; onConfirm: () => void; onReport: () => void; onNext: () => void; onDismiss: () => void;
}) {
  if (card.kind === "loading") {
    return <Card testID="depot-result"><Text style={styles.code}>{card.code.toUpperCase()}</Text><Text style={styles.muted}>Checking the manifest…</Text></Card>;
  }
  if (card.kind === "queued") {
    return (
      <Card style={{ borderWidth: 1, borderColor: colors.warning }} testID="depot-result">
        <View style={styles.top}><Ionicons name="cloud-upload-outline" size={24} color={colors.warning} /><Text style={[styles.title, { color: colors.warning }]}>Saved offline</Text></View>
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
        <View style={styles.top}><Ionicons name="cube" size={24} color={colors.brand} /><Text style={styles.title}>Ready to receive</Text><Badge label={p?.statusLabel || "Expected"} /></View>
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
        <View style={styles.top}><Ionicons name="checkmark-circle" size={28} color={colors.success} /><Text style={[styles.title, { color: colors.success }]}>Received ✓</Text></View>
        <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
        <Text style={styles.bay} testID="result-bay">Sorting bay: {p?.sortingBay || p?.areaCode || "—"}</Text>
        <Text style={styles.muted}>{depotName} · {fmtTime(card.data?.receipt?.at)} · recorded by you{card.data?.receipt?.exception ? ` · ⚠ ${card.data.receipt.exception.label}` : ""}</Text>
        <Button title="Scan next parcel" icon="barcode" onPress={onNext} style={{ marginTop: spacing.md }} testID="result-next" />
      </Card>
    );
  }
  if (card.kind === "sorted") {
    const bay = card.data?.bay;
    return (
      <Card style={{ backgroundColor: colors.successTint }} testID="depot-result">
        <View style={styles.top}>
          <Ionicons name="git-branch" size={26} color={colors.success} />
          <Text style={[styles.title, { color: colors.success }]}>{card.data?.result === "received_sorted" ? "Received & sorted ✓" : "Sorted ✓"}</Text>
        </View>
        <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
        <View style={styles.bayBox} testID="result-bay">
          <Text style={styles.bayLabel}>Place in bay</Text>
          <Text style={styles.bayName}>{bay?.name || p?.sortingBay || "—"}</Text>
          {p?.postcode ? <Text style={styles.bayPc}>{p.postcode}{p.partnerName ? ` · ${p.partnerName}` : ""}</Text> : null}
        </View>
        <Text style={styles.muted}>{depotName} · {fmtTime(card.data?.receipt?.at)} · recorded by you</Text>
        <Button title="Scan next parcel" icon="barcode" onPress={onNext} style={{ marginTop: spacing.md }} testID="result-next" />
      </Card>
    );
  }
  const d = card.data || {};
  const meta = ISSUE[d.result] || ISSUE.error;
  return (
    <Card style={{ borderWidth: 1, borderColor: meta.color }} testID="depot-result">
      <View style={styles.top}><Ionicons name={meta.icon as any} size={24} color={meta.color} /><Text style={[styles.title, { color: meta.color }]} testID="result-issue">{meta.title}</Text></View>
      <Text style={styles.code} testID="result-code">{p?.barcode || card.code}</Text>
      <Text style={styles.muted}>{d.message}</Text>
      {(d.result === "already_received" || d.result === "already_sorted") && d.originalAt ? <Text style={styles.original} testID="result-original">Original {d.result === "already_sorted" ? "sort" : "receipt"} · {fmtTime(d.originalAt)} · {d.originalBy || "depot team"}</Text> : null}
      {p ? <ParcelFacts p={p} /> : null}
      <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
        <View style={{ flex: 1 }}><Button title="Scan next parcel" icon="barcode" onPress={onNext} testID="result-next" /></View>
        {!["already_received", "already_sorted"].includes(d.result) ? <View style={{ flex: 1 }}><Button title="Report" icon="flag-outline" variant="outline" onPress={onReport} testID="result-report" /></View> : null}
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
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs },
  title: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, flex: 1 },
  code: { fontFamily: fonts.display, fontSize: 22, color: colors.text, letterSpacing: 0.6 },
  bay: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, marginTop: 4 },
  bayBox: { marginTop: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, alignItems: "center" },
  bayLabel: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, textTransform: "uppercase", letterSpacing: 0.6 },
  bayName: { fontFamily: fonts.display, fontSize: 26, color: colors.brandDark, textAlign: "center", marginTop: 2, letterSpacing: -0.3 },
  bayPc: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  original: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, marginTop: spacing.sm },
  facts: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.md, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md },
  factLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  factValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 1 },
});
