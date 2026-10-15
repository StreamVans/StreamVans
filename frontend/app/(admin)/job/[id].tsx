import React, { useCallback, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Divider, Field, Input, Loader, SectionTitle, Stars } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { usePolling } from "@/src/hooks/use-polling";
import { adminApprovePayout, adminArchiveJob, adminCancelJob, adminCompleteJob, adminJobDetail, adminMarkPayout } from "@/src/api/client";
import { formatDate, gbp, jobStatusMeta, paymentMeta, payoutStatusMeta, timeAgo, titleCase } from "@/src/utils/format";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Action = "cancel" | "archive" | "approve" | null;
const ACTIVE = ["accepted", "en_route", "loading", "delivered"];

/** Admin → Job detail: the single place to act on a job. Completed/paid jobs can be archived, never deleted. */
export default function AdminJobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [job, setJob] = useState<any | null>(null);
  const [missing, setMissing] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { adminJobDetail(String(id)).then(setJob).catch((e) => { if (e?.status === 404) setMissing(true); }); }, [id]);
  usePolling(load, 15000);

  const run = async (fn: () => Promise<any>, ok: string, close = true) => {
    setBusy(true);
    try { await fn(); toast.show(ok, "success"); if (close) { setAction(null); setReason(""); } load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };

  if (missing) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Job" back /><Text style={[styles.meta, { padding: spacing.lg }]}>This job no longer exists.</Text></View>;
  if (!job) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Job" back /><Loader /></View>;

  const sm = jobStatusMeta(job.status);
  const pm = paymentMeta(job.paymentStatus);
  const po = payoutStatusMeta(job.payoutStatus);
  const canApprove = job.status === "completed" && job.paymentStatus === "paid" && (job.payoutStatus === "awaiting_approval" || (job.payoutStatus === "held" && job.holdReason !== "dispute_open"));
  const needsException = job.payoutStatus === "held";
  const audit: any[] = [...(job.audit || [])].reverse();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={job.jobType} subtitle={`Ref ${job.id}${job.demo ? " · demo record" : ""}`} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
          {job.payoutStatus ? <Badge label={`Payout: ${po.label.toLowerCase()}`} color={po.color} bg={po.bg} icon={po.icon} /> : null}
          {job.hasPod ? <Badge label="POD on file" color={colors.success} bg={colors.successTint} icon="document-attach" /> : job.status === "completed" ? <Badge label="No POD" color={colors.error} bg={colors.errorTint} icon="alert-circle" /> : null}
          {job.dispute?.status === "open" ? <Badge label="Dispute open" color={colors.error} bg={colors.errorTint} icon="warning" /> : null}
          {job.archived ? <Badge label="Archived" color={colors.textSecondary} bg={colors.surfaceSubtle} icon="archive" /> : null}
        </View>

        {job.holdLabel ? (
          <View style={styles.warn}><Ionicons name="lock-closed" size={18} color={colors.warning} /><Text style={styles.warnText}>Payout held: {job.holdLabel}</Text></View>
        ) : null}
        {job.dispatchReview ? (
          <View style={styles.warn}><Ionicons name="alert-circle" size={18} color={colors.warning} /><Text style={styles.warnText}>Dispatch review: {job.dispatchReview.reason}</Text></View>
        ) : null}

        <Card testID="job-money">
          <SectionTitle title="Money" />
          <Row label="Customer paid (gross)" value={job.acceptedAmount ? gbp(job.acceptedAmount) : job.budget ? `Budget ${job.budget}` : "—"} />
          <Row label="Platform commission (5%)" value={gbp(job.commission)} />
          <Row label="Driver earnings (95%)" value={gbp(job.driverEarnings)} strong />
          <Row label="Payout status" value={po.label} />
          {job.payoutPaidAt ? <Row label="Paid out" value={`${formatDate(job.payoutPaidAt)} · ${job.payoutMethod === "stripe_connect" ? "Stripe" : "manual"}`} /> : null}
          {job.payoutApproval?.by ? <Row label="Approved by" value={`${job.payoutApproval.by}${job.payoutApproval.exception ? " (exception)" : ""}`} last /> : <View />}
          {job.refundStatus ? <Row label="Refund" value={titleCase(job.refundStatus)} last /> : null}
          {canApprove && <Button title={needsException ? "Approve with exception" : `Approve payout · ${gbp(job.driverEarnings)}`} icon="checkmark-circle" variant="success" onPress={() => { setReason(""); setAction("approve"); }} style={{ marginTop: spacing.sm }} testID="job-approve" />}
          {job.payoutStatus === "due" && <Button title={`Mark paid · ${gbp(job.driverEarnings)}`} icon="send" variant="success" onPress={() => confirmAction("Mark as paid", `Confirm you have paid ${gbp(job.driverEarnings)} to the driver?`, () => run(() => adminMarkPayout(job.id), "Payout completed"), "Mark paid", false)} style={{ marginTop: spacing.sm }} testID="job-release" />}
        </Card>

        <Card>
          <SectionTitle title="Job" />
          <Row label="Customer" value={job.customerName || "—"} />
          <Row label="Route" value={`${job.pickupArea || "—"} → ${job.deliveryArea || "—"}`} />
          <Row label="Date" value={`${job.date || "flexible"}${job.timeSlot || job.timePreference ? ` · ${job.timeSlot || job.timePreference}` : ""}`} />
          <Row label="Posted" value={`${formatDate(job.createdAt)} (${timeAgo(job.createdAt)})`} />
          {job.completedAt ? <Row label="Completed" value={formatDate(job.completedAt)} /> : null}
          {job.cancelReason ? <Row label="Cancelled" value={job.cancelReason} /> : null}
          <Row label="Bids" value={String(job.bidCount || job.bids?.length || 0)} last />
          {job.itemDescription ? <Text style={styles.desc}>{job.itemDescription}</Text> : null}
        </Card>

        <Card>
          <SectionTitle title="Driver" />
          {job.driver ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{job.driver.name}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}><Stars rating={job.driver.rating || 0} /><Text style={styles.meta}>{job.driver.rating || 0} ({job.driver.reviewCount || 0}) · {job.driver.badge}</Text></View>
                </View>
                <Badge label={job.driver.payoutsEnabled ? "Stripe payouts" : "Manual payout"} color={colors.textSecondary} bg={colors.surfaceSubtle} icon={job.driver.payoutsEnabled ? "card" : "hand-left"} />
              </View>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                {job.driver.phone ? <Button small full={false} title="Call" icon="call" variant="outline" onPress={() => Linking.openURL(`tel:${job.driver.phone}`)} /> : null}
                <Button small full={false} title="Profile" icon="person" variant="ghost" onPress={() => router.push(`/(admin)/driver/${job.assignedDriverId}` as any)} />
              </View>
            </>
          ) : <Text style={styles.meta}>No driver assigned yet.</Text>}
        </Card>

        {job.bids?.length ? (
          <Card>
            <SectionTitle title={`Bids (${job.bids.length})`} />
            {job.bids.map((b: any, i: number) => (
              <View key={b.id}>
                <View style={styles.bid}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name} numberOfLines={1}>{b.driver?.name || b.driverName || "Driver"}</Text>
                    <Text style={styles.meta} numberOfLines={2}>{b.message || b.etaText || ""}</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={styles.amt}>{gbp(b.amount)}</Text>
                    <Text style={styles.meta}>{titleCase(b.status)}</Text>
                  </View>
                </View>
                {i < job.bids.length - 1 && <Divider />}
              </View>
            ))}
          </Card>
        ) : null}

        {audit.length ? (
          <Card>
            <SectionTitle title="Audit trail" />
            {audit.map((a, i) => (
              <View key={i} style={styles.audit}>
                <Ionicons name="ellipse" size={8} color={colors.brand} style={{ marginTop: 6 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.auditText}>{titleCase(a.action)}{a.by ? ` · ${a.by}` : ""}</Text>
                  <Text style={styles.meta}>{formatDate(a.at)}{a.reason ? ` — ${a.reason}` : ""}</Text>
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        <Card>
          <SectionTitle title="Actions" />
          <Text style={styles.meta}>Jobs with payments, messages or proof of delivery are protected: they can be archived but never deleted.</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, flexWrap: "wrap" }}>
            {ACTIVE.includes(job.status) && <Button small full={false} title="Mark completed" icon="checkmark-done" variant="success" onPress={() => confirmAction("Mark completed", "Record this job as completed on the driver's behalf? Payout moves to awaiting approval.", () => run(() => adminCompleteJob(job.id), "Job completed"), "Complete", false)} testID="job-complete" />}
            {!["completed", "cancelled"].includes(job.status) && <Button small full={false} title="Cancel job" icon="close-circle" variant="outline" onPress={() => { setReason(""); setAction("cancel"); }} testID="job-cancel" />}
            {job.canArchive && !job.archived && <Button small full={false} title="Archive" icon="archive" variant="ghost" onPress={() => { setReason(""); setAction("archive"); }} testID="job-archive" />}
          </View>
          {!job.canArchive && ["completed", "cancelled"].includes(job.status) && !job.archived ? <Text style={styles.hint}>Settle the payout / refund before archiving.</Text> : null}
        </Card>
      </ScrollView>

      <Sheet visible={action !== null} onClose={() => setAction(null)} title={action === "cancel" ? "Cancel job" : action === "archive" ? "Archive job" : "Approve payout"} testID="job-action-sheet">
        <View style={{ gap: spacing.md }}>
          {action === "cancel" && <Text style={styles.meta}>The customer and driver are notified with your reason. {job.paymentStatus === "paid" ? "The payment is flagged for refund and no payout is made." : ""}</Text>}
          {action === "archive" && <Text style={styles.meta}>Hides the job from day-to-day lists. Reference, messages, POD and money history are kept.</Text>}
          {action === "approve" && (
            <>
              <View style={styles.moneyRow}>
                <Money label="Gross" value={gbp(job.acceptedAmount)} /><Money label="Commission" value={gbp(job.commission)} /><Money label="Driver earns" value={gbp(job.driverEarnings)} strong />
              </View>
              {needsException ? <View style={styles.warn}><Ionicons name="alert-circle" size={18} color={colors.warning} /><Text style={styles.warnText}>{job.holdLabel}. Approving records a manual exception against your login.</Text></View>
                : <Text style={styles.meta}>{job.driver?.payoutsEnabled ? "Transfer is sent to the driver's Stripe account immediately." : "The driver has no Stripe payout account — the payout becomes due for manual payment."}</Text>}
            </>
          )}
          <Field label={action === "approve" && !needsException ? "Note (optional)" : "Reason (required)"}>
            <Input value={reason} onChangeText={setReason} placeholder={action === "cancel" ? "e.g. customer no longer needs the move" : action === "archive" ? "e.g. settled and closed" : "e.g. POD received by email"} testID="job-action-reason" />
          </Field>
          <Button
            title={action === "cancel" ? "Cancel this job" : action === "archive" ? "Archive job" : needsException ? "Approve with exception" : "Approve payout"}
            icon={action === "cancel" ? "close-circle" : action === "archive" ? "archive" : "checkmark-circle"}
            variant={action === "cancel" ? "danger" : action === "archive" ? "secondary" : "success"}
            loading={busy}
            disabled={(action !== "approve" || needsException) && !reason.trim()}
            onPress={() => action === "cancel" ? run(() => adminCancelJob(job.id, reason.trim()), "Job cancelled")
              : action === "archive" ? run(() => adminArchiveJob(job.id, reason.trim()), "Job archived")
              : run(() => adminApprovePayout(job.id, reason.trim(), needsException), "Payout approved")}
            testID="job-action-confirm"
          />
        </View>
      </Sheet>
    </View>
  );
}

function Row({ label, value, strong, last }: { label: string; value: string; strong?: boolean; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, strong && { color: colors.success }]} numberOfLines={2}>{value}</Text>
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
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, flex: 1 },
  rowValue: { fontFamily: fonts.heading, fontSize: 14, color: colors.text, flexShrink: 1, textAlign: "right" },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.sm },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm, lineHeight: 19 },
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  amt: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
  bid: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  audit: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.xs },
  auditText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  warn: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text, lineHeight: 18 },
  moneyRow: { flexDirection: "row", gap: spacing.sm },
  moneyLabel: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  moneyValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginTop: 1 },
});
