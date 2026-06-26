import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Chip, Field, Input, Stepper } from "@/src/components/ui";
import { PaymentSheet } from "@/src/components/PaymentSheet";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { pickImage } from "@/src/utils/pickImage";
import { SERVICES, VEHICLES } from "@/src/constants/company";
import { gbp, nextDays, TIME_SLOTS, serviceLabel } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const DAYS = nextDays(14);

export default function NewBooking() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const params = useLocalSearchParams<{ service?: string; mode?: string }>();
  const isJob = params.mode === "job";

  const [service, setService] = useState(params.service || "removals");
  const [pickup, setPickup] = useState("");
  const [pickupPC, setPickupPC] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [dropoffPC, setDropoffPC] = useState("");
  const [dateISO, setDateISO] = useState(DAYS[1].iso);
  const [timeSlot, setTimeSlot] = useState("10:00");
  const [items, setItems] = useState("");
  const [itemCount, setItemCount] = useState(1);
  const [helpers, setHelpers] = useState(0);
  const [vehicle, setVehicle] = useState("transit");
  const [budget, setBudget] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);

  const [quote, setQuote] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<any>(null);
  const [payVisible, setPayVisible] = useState(false);

  const stale = () => setQuote(null);

  const addPhoto = async () => {
    const uri = await pickImage();
    if (!uri) {
      toast.show("Photo not added. Check photo permissions in Settings.", "info");
      return;
    }
    setPhotos((p) => [...p, uri]);
  };

  const baseBody = () => ({
    service,
    pickup,
    pickup_postcode: pickupPC,
    dropoff,
    dropoff_postcode: dropoffPC,
    date: dateISO,
    time_slot: timeSlot,
    items,
    item_count: itemCount,
    helpers,
    vehicle_type: vehicle,
    photos,
  });

  const validate = () => {
    if (!pickup || !dropoff) return "Enter pickup and drop-off addresses";
    if (!pickupPC || !dropoffPC) return "Enter both postcodes";
    return null;
  };

  const getQuote = async () => {
    setBusy(true);
    try {
      const q = await api("/quote", { method: "POST", body: { service, pickup_postcode: pickupPC, dropoff_postcode: dropoffPC, helpers, item_count: itemCount, vehicle_type: vehicle } });
      setQuote(q);
    } catch (e: any) {
      toast.show(e.message || "Could not get quote", "error");
    } finally {
      setBusy(false);
    }
  };

  const onPrimary = async () => {
    const err = validate();
    if (err) return toast.show(err, "error");

    if (isJob) {
      setBusy(true);
      try {
        const job = await api("/jobs", { method: "POST", body: { ...baseBody(), budget: Number(budget) || 0 } });
        toast.show("Job posted to the marketplace!", "success");
        router.replace(`/(customer)/booking/${job.id}` as any);
      } catch (e: any) {
        toast.show(e.message || "Could not post job", "error");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!quote) return getQuote();

    // confirm booking then open payment
    setBusy(true);
    try {
      const b = await api("/bookings", { method: "POST", body: baseBody() });
      setCreated(b);
      setPayVisible(true);
    } catch (e: any) {
      toast.show(e.message || "Could not create booking", "error");
    } finally {
      setBusy(false);
    }
  };

  const payDeposit = async () => {
    try {
      await api(`/bookings/${created.id}/deposit`, { method: "POST" });
      setPayVisible(false);
      toast.show("Deposit paid — booking confirmed!", "success");
      router.replace(`/(customer)/booking/${created.id}` as any);
    } catch (e: any) {
      toast.show(e.message || "Payment failed", "error");
    }
  };

  const primaryLabel = isJob ? "Post Job to Marketplace" : quote ? `Confirm & Pay ${gbp(quote.deposit_amount)} Deposit` : "Get Instant Quote";

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={isJob ? "Post a Job" : "New Booking"} back />
      <KeyboardAwareScrollView
        bottomOffset={28}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <Field label="Service">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {SERVICES.map((s) => (
              <Chip key={s.key} label={s.title} icon={s.icon} active={service === s.key} onPress={() => { setService(s.key); stale(); }} testID={`svc-${s.key}`} />
            ))}
          </ScrollView>
        </Field>

        <Card style={{ marginBottom: spacing.lg, gap: 0 }}>
          <Field label="Pickup address">
            <Input value={pickup} onChangeText={setPickup} placeholder="e.g. 12 Oak Lane, Dundee" leftIcon="location" testID="pickup-addr" />
          </Field>
          <Field label="Pickup postcode">
            <Input value={pickupPC} onChangeText={(t) => { setPickupPC(t); stale(); }} placeholder="DD1 2AB" autoCapitalize="characters" testID="pickup-pc" />
          </Field>
          <Field label="Drop-off address">
            <Input value={dropoff} onChangeText={setDropoff} placeholder="e.g. 48 Elm Road, Edinburgh" leftIcon="flag" testID="drop-addr" />
          </Field>
          <Field label="Drop-off postcode">
            <Input value={dropoffPC} onChangeText={(t) => { setDropoffPC(t); stale(); }} placeholder="EH1 4DY" autoCapitalize="characters" testID="drop-pc" />
          </Field>
        </Card>

        <Field label="Date">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {DAYS.map((d) => {
              const active = d.iso === dateISO;
              return (
                <Pressable key={d.iso} onPress={() => setDateISO(d.iso)} style={[styles.dateChip, active && styles.dateChipActive]} testID={`date-${d.iso}`}>
                  <Text style={[styles.dateWk, { color: active ? "#fff" : colors.textSecondary }]}>{d.weekday}</Text>
                  <Text style={[styles.dateNum, { color: active ? "#fff" : colors.text }]}>{d.day}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </Field>

        <Field label="Time slot">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {TIME_SLOTS.map((t) => (
              <Chip key={t} label={t} active={timeSlot === t} onPress={() => setTimeSlot(t)} testID={`time-${t}`} />
            ))}
          </ScrollView>
        </Field>

        <Field label="Items / job description">
          <Input value={items} onChangeText={setItems} placeholder="e.g. 2-bed flat: sofa, fridge, boxes" multiline style={{ minHeight: 70, textAlignVertical: "top" }} testID="items-input" />
        </Field>

        <View style={{ flexDirection: "row", gap: spacing.lg, marginBottom: spacing.md }}>
          <View>
            <Text style={styles.miniLabel}>Items</Text>
            <Stepper value={itemCount} onChange={(n) => { setItemCount(n); stale(); }} min={1} testID="item-count" />
          </View>
          <View>
            <Text style={styles.miniLabel}>Helpers</Text>
            <Stepper value={helpers} onChange={(n) => { setHelpers(n); stale(); }} min={0} max={4} testID="helpers" />
          </View>
        </View>

        <Field label="Vehicle">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {VEHICLES.map((v) => (
              <Chip key={v.key} label={v.label} active={vehicle === v.key} onPress={() => { setVehicle(v.key); stale(); }} testID={`veh-${v.key}`} />
            ))}
          </ScrollView>
        </Field>

        <Field label="Photos (optional)" hint="Helpful for removals & single-item quotes">
          <View style={styles.photoRow}>
            {photos.map((p, i) => (
              <Image key={i} source={{ uri: p }} style={styles.photo} contentFit="cover" />
            ))}
            <Pressable style={styles.addPhoto} onPress={addPhoto} testID="add-photo">
              <Ionicons name="camera" size={22} color={colors.brand} />
              <Text style={styles.addPhotoText}>Add</Text>
            </Pressable>
          </View>
        </Field>

        {isJob && (
          <Field label="Your budget (£, optional)" hint="Drivers will bid around this">
            <Input value={budget} onChangeText={setBudget} placeholder="e.g. 250" keyboardType="number-pad" leftIcon="cash" testID="budget-input" />
          </Field>
        )}

        {quote && !isJob && (
          <Card style={styles.quoteCard} testID="quote-estimate">
            <Text style={styles.quoteHead}>Your instant estimate</Text>
            <Row label={`${serviceLabel(service)} · ~${quote.distance_km} km`} value="" />
            <Row label="Subtotal (excl. VAT)" value={gbp(quote.subtotal)} />
            <Row label="VAT at 20%" value={gbp(quote.vat)} />
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Estimated total</Text>
              <Text style={styles.totalValue}>{gbp(quote.total)}</Text>
            </View>
            <View style={styles.depositRow}>
              <Ionicons name="card" size={15} color={colors.success} />
              <Text style={styles.depositText}>30% deposit to confirm: {gbp(quote.deposit_amount)} · Balance {gbp(quote.balance_due)}</Text>
            </View>
            <Text style={styles.indicative}>Indicative estimate, including VAT at 20%. Final quote confirmed by our team.</Text>
          </Card>
        )}
      </KeyboardAwareScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Button title={primaryLabel} icon={isJob ? "megaphone" : quote ? "card" : "calculator"} loading={busy} onPress={onPrimary} variant={quote && !isJob ? "success" : "primary"} testID="booking-primary" />
      </View>

      {created && (
        <PaymentSheet
          visible={payVisible}
          onClose={() => setPayVisible(false)}
          amount={created.deposit_amount}
          title="Pay 30% deposit"
          subtitle={`${created.reference} · ${serviceLabel(created.service)} · Total ${gbp(created.total)}`}
          onPay={payDeposit}
        />
      )}
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  dateChip: { width: 58, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", gap: 2 },
  dateChipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dateWk: { fontFamily: fonts.medium, fontSize: 11 },
  dateNum: { fontFamily: fonts.display, fontSize: 18 },
  miniLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.sm },
  photoRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  photo: { width: 64, height: 64, borderRadius: radius.md },
  addPhoto: { width: 64, height: 64, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.brandTintBorder, borderStyle: "dashed", backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  addPhotoText: { fontFamily: fonts.medium, fontSize: 11, color: colors.brand },
  quoteCard: { backgroundColor: colors.brandTint, marginTop: spacing.sm },
  quoteHead: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.brandDark, marginBottom: spacing.md },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  rowLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  totalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.brandTintBorder },
  totalLabel: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark },
  totalValue: { fontFamily: fonts.display, fontSize: 22, color: colors.brandDark },
  depositRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md, backgroundColor: colors.successTint, padding: spacing.sm, borderRadius: radius.sm },
  depositText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.success },
  indicative: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: spacing.sm },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
});
