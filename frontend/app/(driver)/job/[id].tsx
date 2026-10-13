import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams, useFocusEffect } from "expo-router";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Field, Input, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { availableJobs, submitBid, withdrawBid } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverJobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [job, setJob] = useState<any>(null);
  const [notFound, setNotFound] = useState(false);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [eta, setEta] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    availableJobs().then((jobs) => {
      const j = jobs.find((x: any) => x.id === id);
      if (!j) { setNotFound(true); return; }
      setJob(j);
      if (j.myBid) setAmount(String(j.myBid.amount));
    }).catch((e) => toast.show(e.message, "error"));
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const submit = async () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return toast.show("Enter a valid bid amount", "error");
    setBusy(true);
    try {
      await submitBid(id!, { amount: amt, message, etaText: eta });
      toast.show(job?.myBid ? "Bid updated" : "Bid submitted", "success");
      router.back();
    } catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };

  const withdraw = async () => {
    setBusy(true);
    try { await withdrawBid(id!); toast.show("Bid withdrawn", "success"); router.back(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };

  if (notFound) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Job" back variant="driver" />
        <View style={{ padding: spacing.lg, alignItems: "center", gap: spacing.md, marginTop: spacing.xl }}>
          <Ionicons name="close-circle" size={44} color={colors.textMuted} />
          <Text style={{ fontFamily: fonts.medium, color: colors.textSecondary, textAlign: "center" }}>This job is no longer available — it may have been booked or expired.</Text>
          <Button title="Back to jobs" variant="driver" onPress={() => router.back()} />
        </View>
      </View>
    );
  }
  if (!job) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Job" back variant="driver" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={job.jobType} subtitle={`${job.pickupArea} → ${job.deliveryArea}`} back variant="driver" />
      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }} keyboardShouldPersistTaps="handled" bottomOffset={20}>
        {job.myBid && <Badge label={`Your current bid: £${job.myBid.amount}`} color={colors.accent} bg={colors.accentTint} icon="pricetag" />}
        <Card style={{ marginTop: job.myBid ? spacing.md : 0 }}>
          <Row icon="calendar" label="When" value={`${job.date || "Flexible"} · ${job.timePreference || ""}`} />
          <Row icon="location" label="Pickup area" value={job.pickupArea} />
          <Row icon="flag" label="Delivery area" value={job.deliveryArea} />
          {job.itemDescription ? <Row icon="cube" label="Items" value={job.itemDescription} /> : null}
          {job.accessNotes ? <Row icon="information-circle" label="Access" value={job.accessNotes} /> : null}
          {job.budget ? <Row icon="cash" label="Customer budget" value={job.budget} /> : null}
        </Card>
        <Text style={styles.note}>Full address & customer contact unlock automatically once the customer accepts your bid and pays.</Text>

        <Card style={{ marginTop: spacing.md }}>
          <Field label="Your bid (£)"><Input value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ""))} keyboardType="decimal-pad" placeholder="220" leftIcon="cash" testID="bid-amount" /></Field>
          <Field label="Message to customer (optional)"><Input value={message} onChangeText={setMessage} placeholder="e.g. Includes 2 movers + straps" multiline style={{ height: 60, textAlignVertical: "top" }} /></Field>
          <Field label="ETA / availability (optional)"><Input value={eta} onChangeText={setEta} placeholder="Can do Saturday morning" leftIcon="time" /></Field>
          <Button title={job.myBid ? "Update bid" : "Submit bid"} variant="driver" icon="send" onPress={submit} loading={busy} testID="submit-bid" />
          {job.myBid && <Button title="Withdraw bid" variant="outline" icon="trash" onPress={withdraw} loading={busy} style={{ marginTop: spacing.sm }} />}
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}

function Row({ icon, label, value }: { icon: string; label: string; value?: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon as any} size={16} color={colors.accent} style={{ marginTop: 2 }} />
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
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 17 },
});
