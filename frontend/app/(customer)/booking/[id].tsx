import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Loader, SectionTitle, Segmented, Stepper } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { createCheckout, getBooking, repeatBooking } from "@/src/api/client";
import { payWithStripe } from "@/src/utils/pay";
import { bookingStatusMeta, gbp, paymentMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function CustomerBooking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [b, setB] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [freq, setFreq] = useState<"weekly" | "biweekly" | "monthly">("weekly");
  const [times, setTimes] = useState(4);
  const [repeating, setRepeating] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    getBooking(id).then(setB).catch((e) => toast.show(e.message, "error"));
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const pay = async (paymentType: "deposit" | "full") => {
    setBusy(true);
    try {
      const total = Number(b.total || 0);
      const amount = paymentType === "deposit" ? +(total * 0.3).toFixed(2) : total;
      const session = await createCheckout(id!, amount, paymentType);
      const res = await payWithStripe(session);
      if (res === "paid") toast.show("Payment received — booking confirmed!", "success");
      else if (res === "cancelled") toast.show("Payment cancelled", "error");
      else toast.show("Checking payment status…", "info");
      load();
    } catch (e: any) {
      toast.show(e.message || "Payment failed", "error");
    } finally { setBusy(false); }
  };

  if (!b) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Booking" back /><Loader /></View>;

  const doRepeat = async () => {
    setRepeating(true);
    try {
      const res = await repeatBooking(id!, freq, times);
      const made = res.created?.length || 0;
      const skipped = res.skipped?.length || 0;
      toast.show(
        made
          ? `${made} repeat booking${made === 1 ? "" : "s"} created${skipped ? ` (${skipped} date${skipped === 1 ? "" : "s"} unavailable)` : ""}`
          : "No repeats created — those dates are fully booked",
        made ? "success" : "error",
      );
    } catch (e: any) {
      toast.show(e.message || "Could not create repeats", "error");
    } finally { setRepeating(false); }
  };

  const sm = bookingStatusMeta(b.status);
  const pm = paymentMeta(b.paymentStatus);
  const total = Number(b.total || 0);
  const deposit = +(total * 0.3).toFixed(2);
  const needsPay = b.paymentStatus === "unpaid";
  const balance = Number(b.balanceDue || 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={b.package || b.category} subtitle={b.id} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <View style={{ flexDirection: "row", gap: 6, marginBottom: spacing.md }}>
          <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
        </View>

        <Card>
          <Row icon="pricetag" label="Category" value={b.category} />
          <Row icon="calendar" label="Date & time" value={`${b.date} · ${b.slot || ""}`} />
          {b.pickup ? <Row icon="location" label="Pickup" value={b.pickup} /> : null}
          {b.dropoff ? <Row icon="flag" label="Drop-off" value={b.dropoff} /> : null}
          {b.notes ? <Row icon="document-text" label="Notes" value={b.notes} /> : null}
        </Card>

        <SectionTitle title="Price breakdown" />
        <Card>
          {(b.breakdown || []).map((x: any, i: number) => (
            <View key={i} style={styles.brk}><Text style={styles.brkLabel}>{x.label}</Text><Text style={styles.brkVal}>{gbp(x.amount)}</Text></View>
          ))}
          <View style={styles.brk}><Text style={styles.brkLabel}>VAT (20%)</Text><Text style={styles.brkVal}>{gbp(b.vat)}</Text></View>
          <View style={[styles.brk, { borderTopWidth: 1, borderTopColor: colors.divider, marginTop: 4, paddingTop: 8 }]}>
            <Text style={styles.total}>Total</Text><Text style={styles.total}>{gbp(total)}</Text>
          </View>
          {b.amountPaid ? <View style={styles.brk}><Text style={styles.brkLabel}>Paid</Text><Text style={[styles.brkVal, { color: colors.success }]}>{gbp(b.amountPaid)}</Text></View> : null}
          {balance > 0 ? <View style={styles.brk}><Text style={styles.brkLabel}>Balance due</Text><Text style={styles.brkVal}>{gbp(balance)}</Text></View> : null}
        </Card>

        {needsPay && (
          <>
            <Button title={`Pay 30% deposit · ${gbp(deposit)}`} icon="card" onPress={() => pay("deposit")} loading={busy} style={{ marginTop: spacing.lg }} testID="pay-deposit" />
            <Button title={`Pay in full · ${gbp(total)}`} variant="outline" icon="wallet" onPress={() => pay("full")} loading={busy} style={{ marginTop: spacing.sm }} testID="pay-full" />
          </>
        )}
        {b.paymentStatus === "deposit_paid" && balance > 0 && (
          <Button title={`Pay balance · ${gbp(balance)}`} icon="card" onPress={() => pay("full")} loading={busy} style={{ marginTop: spacing.lg }} testID="pay-balance" />
        )}
        {b.paymentStatus === "paid" && (
          <Card flat style={{ marginTop: spacing.lg, backgroundColor: colors.successTint }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={{ fontFamily: fonts.semibold, color: colors.success }}>Fully paid — see you on {b.date}!</Text>
            </View>
          </Card>
        )}

        <SectionTitle title="Repeat this booking" />
        <Card>
          {b.recurrence ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md }}>
              <Ionicons name="repeat" size={16} color={colors.brand} />
              <Text style={styles.seriesNote}>Part of a {b.recurrence.frequency} series (repeat #{b.recurrence.index})</Text>
            </View>
          ) : (
            <Text style={styles.repeatSub}>Same package, addresses and time slot — just pick how often. Ideal for regular business runs.</Text>
          )}
          <Segmented
            options={[{ key: "weekly", label: "Weekly" }, { key: "biweekly", label: "Every 2 wks" }, { key: "monthly", label: "Monthly" }]}
            value={freq}
            onChange={setFreq}
            testID="repeat-freq"
          />
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.md }}>
            <Text style={styles.repeatLabel}>Number of repeats</Text>
            <Stepper value={times} onChange={setTimes} min={1} max={12} testID="repeat-count" />
          </View>
          <Button title={`Create ${times} repeat booking${times === 1 ? "" : "s"}`} icon="repeat" variant="success" onPress={doRepeat} loading={repeating} style={{ marginTop: spacing.md }} testID="create-repeats" />
          <Text style={styles.repeatNote}>Each repeat is its own booking — unavailable dates are skipped automatically{b.paymentChoice === "Pay online" ? ", and each can be paid from its booking page" : ""}.</Text>
        </Card>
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
  brk: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  brkLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, flex: 1 },
  brkVal: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  total: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  repeatSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginBottom: spacing.md, lineHeight: 17 },
  seriesNote: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand },
  repeatLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  repeatNote: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 15 },
});
