import React, { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Field, Input, Loader, SectionTitle, Stars } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { DriverMap } from "@/src/components/DriverMap";
import { acceptBid, cancelJob, confirmJobComplete, manageJob, raiseDispute, reviewJob } from "@/src/api/client";
import { payWithStripe } from "@/src/utils/pay";
import { gbp, jobStatusMeta, paymentMeta } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const FLOW = [
  { key: "accepted", label: "Booked" },
  { key: "en_route", label: "En route" },
  { key: "loading", label: "Loading" },
  { key: "delivered", label: "Delivered" },
  { key: "completed", label: "Completed" },
];

export default function CustomerJob() {
  const { id, token } = useLocalSearchParams<{ id: string; token: string }>();
  const toast = useToast();
  const [job, setJob] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [disputeText, setDisputeText] = useState("");

  const load = useCallback(() => {
    if (!id || !token) return;
    manageJob(id, token).then(setJob).catch((e) => toast.show(e.message, "error"));
  }, [id, token]);

  // Initial fetch + 12s live-tracking refresh while the driver is on the move.
  // (Single effect — useFocusEffect loops on web where the screen is always "focused".)
  const tracking = ["en_route", "loading", "delivered"].includes(job?.status);
  useEffect(() => {
    load();
    if (!tracking) return;
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [load, tracking]);

  const onAccept = async (bidId: string) => {
    setBusy(true);
    try {
      const session = await acceptBid(id!, token!, bidId);
      const res = await payWithStripe(session);
      if (res === "paid") toast.show("Payment complete — driver booked!", "success");
      else if (res === "cancelled") toast.show("Payment cancelled", "error");
      else toast.show("Checking payment status…", "info");
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not process", "error");
    } finally { setBusy(false); }
  };

  const onConfirm = async () => {
    setBusy(true);
    try { await confirmJobComplete(id!, token!); toast.show("Job completed — thank you!", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };
  const onReview = async () => {
    setBusy(true);
    try { await reviewJob(id!, token!, rating, reviewText); toast.show("Review submitted", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };
  const onCancel = async () => {
    setBusy(true);
    try { const r = await cancelJob(id!, token!); toast.show(r.refund ? "Cancelled — refund flagged" : "Job cancelled", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };
  const onDispute = async () => {
    if (!disputeText.trim()) return toast.show("Describe the issue", "error");
    setBusy(true);
    try { await raiseDispute(id!, token!, disputeText); toast.show("Dispute raised — we'll be in touch", "success"); setDisputeText(""); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };

  if (!job) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Job" back /><Loader /></View>;

  const sm = jobStatusMeta(job.status);
  const pm = paymentMeta(job.paymentStatus);
  const isOpen = job.status === "open";
  const active = ["accepted", "en_route", "loading", "delivered", "completed"].includes(job.status);
  const flowIdx = FLOW.findIndex((s) => s.key === job.status);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={job.jobType} subtitle={job.id} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <View style={{ flexDirection: "row", gap: 6, marginBottom: spacing.md }}>
          <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
          {job.expired && <Badge label="Expired" color={colors.error} bg={colors.errorTint} icon="alert-circle" />}
        </View>

        <Card>
          <Row icon="calendar" label="Date" value={`${job.date || "Flexible"} · ${job.timePreference || ""}`} />
          <Row icon="location" label="Pickup" value={job.pickupFull} />
          <Row icon="flag" label="Drop-off" value={job.deliveryFull} />
          {job.itemDescription ? <Row icon="cube" label="Items" value={job.itemDescription} /> : null}
          {job.accessNotes ? <Row icon="information-circle" label="Access" value={job.accessNotes} /> : null}
          {job.budget ? <Row icon="cash" label="Budget" value={job.budget} /> : null}
        </Card>

        {active && flowIdx >= 0 && (
          <>
            <SectionTitle title="Progress" />
            <Card>
              {FLOW.map((s, i) => {
                const done = i <= flowIdx;
                return (
                  <View key={s.key} style={styles.tl}>
                    <View style={[styles.tlDot, done && { backgroundColor: colors.brand, borderColor: colors.brand }]}>
                      {done && <Ionicons name="checkmark" size={11} color="#fff" />}
                    </View>
                    <Text style={[styles.tlLabel, done && { color: colors.text, fontFamily: fonts.semibold }]}>{s.label}</Text>
                  </View>
                );
              })}
            </Card>
          </>
        )}

        {job.driverLocation && ["en_route", "loading", "delivered"].includes(job.status) && (
          <>
            <SectionTitle title="Live tracking" />
            <DriverMap location={job.driverLocation} />
          </>
        )}

        {job.driver && (
          <>
            <SectionTitle title="Your driver" />
            <Card>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View style={styles.dAvatar}><Ionicons name="person" size={22} color="#fff" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dName}>{job.driver.name} {job.driver.badge ? `· ${job.driver.badge}` : ""}</Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <Stars rating={job.driver.rating} />
                    <Text style={styles.dMeta}>{job.driver.rating} ({job.driver.reviewCount}) · {job.driver.completedJobs} jobs</Text>
                  </View>
                  {job.driver.vehicleType ? <Text style={styles.dMeta}>{job.driver.vehicleType}</Text> : null}
                </View>
              </View>
              {job.driver.phone && (
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                  <Button small title="Call" icon="call" onPress={() => Linking.openURL(`tel:${job.driver.phone}`)} />
                  <Button small variant="success" title="Chat" icon="chatbubbles" onPress={() => router.push(`/(customer)/chat/${job.id}?token=${token}`)} testID="open-chat" />
                </View>
              )}
            </Card>
          </>
        )}

        {isOpen && (
          <>
            <SectionTitle title={`Driver bids (${job.bids?.length || 0})`} />
            {(job.bids || []).length === 0 && <Text style={styles.empty}>No bids yet. Verified drivers will bid shortly.</Text>}
            {(job.bids || []).map((b: any) => (
              <Card key={b.id} style={{ marginBottom: spacing.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dName}>{b.driver.name} {b.driver.featured ? "⭐" : ""}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Stars rating={b.driver.rating} />
                      <Text style={styles.dMeta}>{b.driver.rating || 0} ({b.driver.reviewCount || 0}) · {b.driver.badge}</Text>
                    </View>
                  </View>
                  <Text style={styles.bidAmt}>{gbp(b.amount)}</Text>
                </View>
                {b.message ? <Text style={styles.bidMsg}>&ldquo;{b.message}&rdquo;</Text> : null}
                {b.etaText ? <Text style={styles.dMeta}>ETA: {b.etaText}</Text> : null}
                <Button small title={`Accept & pay ${gbp(b.amount)}`} icon="card" variant="success" onPress={() => onAccept(b.id)} loading={busy} style={{ marginTop: spacing.sm }} testID={`accept-${b.id}`} />
              </Card>
            ))}
          </>
        )}

        {job.status === "delivered" && (
          <Button title="Confirm completion" icon="checkmark-done-circle" variant="success" onPress={onConfirm} loading={busy} style={{ marginTop: spacing.lg }} testID="confirm-complete" />
        )}

        {job.status === "completed" && !job.reviewed && (
          <>
            <SectionTitle title="Rate your driver" />
            <Card>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Pressable key={n} onPress={() => setRating(n)} testID={`star-${n}`}>
                    <Ionicons name={n <= rating ? "star" : "star-outline"} size={30} color={colors.accent} />
                  </Pressable>
                ))}
              </View>
              <Field label="Review (optional)"><Input value={reviewText} onChangeText={setReviewText} placeholder="How was the service?" multiline style={{ height: 70, textAlignVertical: "top" }} /></Field>
              <Button title="Submit review" icon="send" onPress={onReview} loading={busy} testID="submit-review" />
            </Card>
          </>
        )}

        {job.status === "completed" && job.reviewed && (
          <Card style={{ marginTop: spacing.lg }}>
            <Text style={styles.dName}>You rated {job.rating}/5 ⭐</Text>
          </Card>
        )}

        {job.paymentStatus === "paid" && job.status !== "completed" && job.status !== "cancelled" && (
          <>
            <SectionTitle title="Something wrong?" />
            <Card>
              <Field label="Raise a dispute"><Input value={disputeText} onChangeText={setDisputeText} placeholder="Describe the issue…" multiline style={{ height: 60, textAlignVertical: "top" }} /></Field>
              <Button small variant="outline" title="Raise dispute" icon="warning" onPress={onDispute} loading={busy} />
            </Card>
          </>
        )}

        {job.status !== "completed" && job.status !== "cancelled" && (
          <Button title="Cancel job" variant="danger" icon="close-circle" onPress={onCancel} loading={busy} style={{ marginTop: spacing.lg }} testID="cancel-job" />
        )}
      </ScrollView>
    </View>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value?: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon as any} size={16} color={colors.brand} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value || "—"}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  infoRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  infoLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted, textTransform: "uppercase" },
  infoValue: { fontFamily: fonts.medium, fontSize: 14, color: colors.text, marginTop: 2 },
  tl: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 6 },
  tlDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  tlLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  dAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  dName: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  dMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  bidAmt: { fontFamily: fonts.display, fontSize: 18, color: colors.brand },
  bidMsg: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm, fontStyle: "italic" },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, paddingVertical: spacing.md },
});
