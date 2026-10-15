import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Field, Input, Loader, Segmented } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { adminApprovePayout, adminDisputes, adminMarkPayout, adminMarkRefund, adminPayouts, adminRefunds, adminResolveDispute } from "@/src/api/client";
import { formatDate, gbp, payoutStatusMeta, titleCase } from "@/src/utils/format";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Tab = "payouts" | "refunds" | "disputes";
type Group = "awaiting_approval" | "held" | "due" | "paid";
const GROUPS: { key: Group; title: string; blurb: string }[] = [
  { key: "awaiting_approval", title: "Awaiting approval", blurb: "Completed with proof of delivery — review and approve to release the driver's earnings." },
  { key: "held", title: "Held", blurb: "Blocked until the issue is cleared (dispute, missing POD, or job still in progress)." },
  { key: "due", title: "Due", blurb: "Approved. Driver has no Stripe payout account — pay manually, then mark as paid." },
  { key: "paid", title: "Completed", blurb: "Released to the driver." },
];

/** Admin → Finance. Payouts follow the state machine held → awaiting approval → due/paid; refunds and disputes alongside. */
export default function AdminFinance() {
  const toast = useToast();
  const params = useLocalSearchParams<{ tab?: string; group?: string }>();
  const [tab, setTab] = useState<Tab>("payouts");
  const [group, setGroup] = useState<Group>("awaiting_approval");
  const [data, setData] = useState<Record<Tab, any[]>>({ payouts: [], refunds: [], disputes: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [approving, setApproving] = useState<any | null>(null);
  const [note, setNote] = useState("");
  const firstLoad = useRef(true);

  useEffect(() => {
    if (params.tab && ["payouts", "refunds", "disputes"].includes(params.tab)) setTab(params.tab as Tab);
    if (params.group && GROUPS.some((g) => g.key === params.group)) setGroup(params.group as Group);
  }, [params.tab, params.group]);

  const load = useCallback(async () => {
    try {
      const [p, r, d] = await Promise.all([adminPayouts(), adminRefunds(), adminDisputes()]);
      setData({ payouts: p, refunds: r, disputes: d });
      // First visit without a deep link: open the first group that actually has work in it.
      if (!params.group && firstLoad.current) setGroup((g) => (p.some((j: any) => j.payoutStatus === g) ? g : (GROUPS.find((x) => p.some((j: any) => j.payoutStatus === x.key))?.key || g)));
      firstLoad.current = false;
    } catch { /* keep last good data */ } finally { setLoading(false); }
  }, [params.group]);
  usePolling(load, 20000);

  const approve = async (j: any, overrideHold = false) => {
    setBusy(j.id);
    try {
      const r = await adminApprovePayout(j.id, note, overrideHold);
      toast.show(r.payoutStatus === "paid" ? "Payout sent via Stripe" : "Payout approved — now due for manual payment", "success");
      setApproving(null); setNote(""); load();
    } catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const releasePayout = (j: any) => {
    confirmAction("Mark as paid", `Confirm you have paid ${gbp(j.driverEarnings)} to ${j.driver?.name || "the driver"}?`, async () => {
      setBusy(j.id);
      try { const r = await adminMarkPayout(j.id); toast.show(`Payout completed (${r.method === "stripe_connect" ? "Stripe" : "manual"})`, "success"); load(); }
      catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
    }, "Mark paid", false);
  };
  const markRefund = async (id: string) => {
    setBusy(id);
    try { const r = await adminMarkRefund(id); toast.show(`Refund processed (${r.method})`, "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const resolve = (id: string) => {
    confirmAction("Resolve dispute", "Mark this dispute as resolved? A held payout moves back to awaiting approval.", async () => {
      setBusy(id);
      try { await adminResolveDispute(id, "Resolved by staff via app"); toast.show("Dispute resolved", "success"); load(); }
      catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
    }, "Resolve", false);
  };

  const payouts = data.payouts;
  const inGroup = (g: Group) => payouts.filter((j) => j.payoutStatus === g);
  const sum = (list: any[]) => list.reduce((s, j) => s + (Number(j.driverEarnings) || 0), 0);
  const current = GROUPS.find((g) => g.key === group)!;
  const list = tab === "payouts" ? inGroup(group) : data[tab];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Finance" subtitle="Payouts · refunds · disputes" back />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
        <Segmented
          options={[
            { key: "payouts", label: `Payouts (${payouts.filter((j) => j.payoutStatus !== "paid").length})` },
            { key: "refunds", label: `Refunds (${data.refunds.filter((j) => j.refundStatus === "due").length})` },
            { key: "disputes", label: `Disputes (${data.disputes.filter((j) => j.dispute?.status !== "resolved").length})` },
          ]}
          value={tab}
          onChange={(k) => setTab(k as Tab)}
          testID="finance-tabs"
        />
      </View>
      {loading ? <Loader /> : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
        >
          {tab === "payouts" && (
            <>
              <View style={styles.groups}>
                {GROUPS.map((g) => {
                  const m = payoutStatusMeta(g.key);
                  const items = inGroup(g.key);
                  const active = g.key === group;
                  return (
                    <Pressable key={g.key} onPress={() => setGroup(g.key)} style={[styles.groupTile, active && { borderColor: m.color, backgroundColor: m.bg }]} accessibilityRole="button" accessibilityState={{ selected: active }} testID={`payout-group-${g.key}`}>
                      <Text style={[styles.groupTitle, active && { color: m.color }]} numberOfLines={1}>{g.title}</Text>
                      <Text style={styles.groupAmt} numberOfLines={1} adjustsFontSizeToFit>{gbp(sum(items))}</Text>
                      <Text style={styles.groupCount}>{items.length} job{items.length === 1 ? "" : "s"}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.blurb}>{current.blurb}</Text>
              {list.length === 0 && <EmptyState icon="cash-outline" title={`Nothing ${current.title.toLowerCase()}`} subtitle="No driver payouts in this state." />}
              {list.map((j) => {
                const m = payoutStatusMeta(j.payoutStatus);
                return (
                  <Card key={j.id} style={{ marginBottom: spacing.md }} testID={`payout-${j.id}`}>
                    <Pressable onPress={() => router.push(`/(admin)/job/${j.id}` as any)} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }} accessibilityRole="button">
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.title} numberOfLines={1}>{j.jobType}</Text>
                        <Text style={styles.meta}>{j.driver?.name || "—"}{j.completedAt ? ` · completed ${formatDate(j.completedAt)}` : ""}</Text>
                      </View>
                      <Badge label={m.label} color={m.color} bg={m.bg} icon={m.icon} />
                    </Pressable>
                    <View style={styles.money}>
                      <Money label="Gross" value={gbp(j.acceptedAmount)} />
                      <Money label="Commission" value={gbp(j.commission)} />
                      <Money label="Driver earns" value={gbp(j.driverEarnings)} strong />
                    </View>
                    <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: spacing.sm }}>
                      <Badge label={j.hasPod ? "POD on file" : "No POD"} color={j.hasPod ? colors.success : colors.error} bg={j.hasPod ? colors.successTint : colors.errorTint} icon={j.hasPod ? "document-attach" : "alert-circle"} />
                      {j.holdLabel ? <Badge label={j.holdLabel} color={colors.textSecondary} bg={colors.surfaceSubtle} icon="lock-closed" /> : null}
                      <Badge label={j.driverPayoutsEnabled ? "Stripe payouts on" : "Manual payout"} color={colors.textSecondary} bg={colors.surfaceSubtle} icon={j.driverPayoutsEnabled ? "card" : "hand-left"} />
                    </View>
                    {j.payoutStatus === "awaiting_approval" && (
                      <Button small title={`Approve payout · ${gbp(j.driverEarnings)}`} icon="checkmark-circle" variant="success" onPress={() => { setNote(""); setApproving(j); }} loading={busy === j.id} style={{ marginTop: spacing.md }} testID={`approve-${j.id}`} />
                    )}
                    {j.payoutStatus === "held" && j.status === "completed" && j.holdReason !== "dispute_open" && (
                      <Button small title="Review & approve anyway" icon="shield-checkmark" variant="outline" onPress={() => { setNote(""); setApproving(j); }} loading={busy === j.id} style={{ marginTop: spacing.md }} testID={`override-${j.id}`} />
                    )}
                    {j.payoutStatus === "held" && j.holdReason === "dispute_open" && (
                      <Text style={styles.hint}>Resolve the dispute first — the payout then returns to awaiting approval.</Text>
                    )}
                    {j.payoutStatus === "due" && (
                      <Button small title={`Mark paid · ${gbp(j.driverEarnings)}`} icon="send" variant="success" onPress={() => releasePayout(j)} loading={busy === j.id} style={{ marginTop: spacing.md }} testID={`release-${j.id}`} />
                    )}
                    {j.payoutStatus === "paid" && (
                      <Text style={styles.hint}>Paid {formatDate(j.payoutPaidAt)} · {j.payoutMethod === "stripe_connect" ? "Stripe Connect transfer" : "manual bank payment"}{j.payoutApproval?.by ? ` · approved by ${j.payoutApproval.by}` : ""}</Text>
                    )}
                  </Card>
                );
              })}
            </>
          )}

          {tab === "refunds" && (list.length === 0 ? <EmptyState icon="return-down-back-outline" title="No refunds" subtitle="Nothing needs action right now." /> : list.map((j) => (
            <Card key={j.id} style={{ marginBottom: spacing.md }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{j.jobType}</Text>
                  <Text style={styles.meta}>{j.customerName} · {gbp(j.acceptedAmount)}</Text>
                </View>
                <Badge label={titleCase(j.refundStatus)} color={j.refundStatus === "refunded" ? colors.success : colors.error} bg={j.refundStatus === "refunded" ? colors.successTint : colors.errorTint} icon="return-down-back" />
              </View>
              {j.refundStatus === "due" && <Button small title="Mark refunded" icon="checkmark" variant="outline" onPress={() => markRefund(j.id)} loading={busy === j.id} style={{ marginTop: spacing.sm }} />}
            </Card>
          )))}

          {tab === "disputes" && (list.length === 0 ? <EmptyState icon="shield-checkmark-outline" title="No disputes" subtitle="Nothing needs action right now." /> : list.map((j) => (
            <Card key={j.id} style={{ marginBottom: spacing.md }}>
              <Text style={styles.title}>{j.jobType}</Text>
              <Text style={styles.meta}>{j.customerName} · {gbp(j.acceptedAmount)} · {j.driver?.name || "no driver"}</Text>
              <Text style={styles.dispute}>&ldquo;{j.dispute?.reason || j.dispute?.details}&rdquo; — {j.dispute?.by || "customer"}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm }}>
                <Badge label={titleCase(j.dispute?.status || "open")} color={j.dispute?.status === "resolved" ? colors.success : colors.error} bg={j.dispute?.status === "resolved" ? colors.successTint : colors.errorTint} icon="warning" />
                {j.dispute?.status !== "resolved" && <Button small full={false} title="Resolve" icon="checkmark-done" onPress={() => resolve(j.id)} loading={busy === j.id} />}
              </View>
            </Card>
          )))}
        </ScrollView>
      )}

      <Sheet visible={!!approving} onClose={() => setApproving(null)} title="Approve payout" testID="approve-sheet">
        {approving ? (
          <View style={{ gap: spacing.md }}>
            <Text style={styles.sheetLine}>{approving.jobType} · {approving.driver?.name}</Text>
            <View style={styles.money}>
              <Money label="Gross" value={gbp(approving.acceptedAmount)} />
              <Money label="Commission" value={gbp(approving.commission)} />
              <Money label="Driver earns" value={gbp(approving.driverEarnings)} strong />
            </View>
            {approving.holdLabel ? (
              <View style={styles.warn}><Ionicons name="alert-circle" size={18} color={colors.warning} /><Text style={styles.warnText}>{approving.holdLabel}. Approving records a manual exception against your login.</Text></View>
            ) : (
              <Text style={styles.hint}>{approving.driverPayoutsEnabled ? "The driver is onboarded with Stripe — the transfer is sent immediately." : "The driver has no Stripe payout account — the payout becomes due for manual bank payment."}</Text>
            )}
            <Field label={approving.holdLabel ? "Reason (required)" : "Note (optional)"}>
              <Input value={note} onChangeText={setNote} placeholder={approving.holdLabel ? "e.g. POD received by email from customer" : "Internal note"} testID="approve-note" />
            </Field>
            <Button title={approving.holdLabel ? "Approve with exception" : `Approve · ${gbp(approving.driverEarnings)}`} icon="checkmark-circle" variant="success" onPress={() => approve(approving, !!approving.holdLabel)} loading={busy === approving.id} disabled={!!approving.holdLabel && !note.trim()} testID="approve-confirm" />
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

function Money({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.moneyLabel}>{label}</Text>
      <Text style={[styles.moneyValue, strong && { color: colors.success }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.sm },
  groupTile: { width: "48%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, padding: spacing.md, minHeight: 76 },
  groupTitle: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  groupAmt: { fontFamily: fonts.display, fontSize: 20, color: colors.text, marginTop: 2 },
  groupCount: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  blurb: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 17 },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  money: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  moneyLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  moneyValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginTop: 1 },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 17 },
  dispute: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm, fontStyle: "italic" },
  sheetLine: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  warn: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text, lineHeight: 18 },
});
