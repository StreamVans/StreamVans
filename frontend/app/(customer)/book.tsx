import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Chip, Field, Input, Loader, SectionTitle, Segmented, Stepper } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { AddressPicker } from "@/src/components/SavedAddresses";
import { useAuth } from "@/src/context/AuthContext";
import { createBooking, getConfig, getQuote } from "@/src/api/client";
import { gbp, nextDays } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const DAYS = nextDays(14);

function Checkbox({ checked, label, onToggle, testID }: { checked: boolean; label: string; onToggle: () => void; testID?: string }) {
  return (
    <Pressable onPress={onToggle} style={styles.check} testID={testID}>
      <View style={[styles.checkBox, checked && { backgroundColor: colors.brand, borderColor: colors.brand }]}>
        {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
      </View>
      <Text style={styles.checkLabel}>{label}</Text>
    </Pressable>
  );
}

export default function Book() {
  const toast = useToast();
  const { profile } = useAuth();
  const [config, setConfig] = useState<any>(null);
  const [category, setCategory] = useState<string>("");
  const [pkgId, setPkgId] = useState<string>("");
  const [fields, setFields] = useState<any>({});
  const [date, setDate] = useState(DAYS[1].iso);
  const [slot, setSlot] = useState<string>("");
  const [quote, setQuote] = useState<any>(null);
  const [pickup, setPickup] = useState("");
  const [dropoff, setDropoff] = useState("");
  const [notes, setNotes] = useState("");
  const [policies, setPolicies] = useState({ terms: false, privacy: false, insurance: false, accuracy: false });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getConfig().then((c) => {
      setConfig(c);
      setCategory(c.categories[0]);
      setSlot(c.timeSlots[0]);
    }).catch((e) => toast.show(e.message, "error"));
  }, []);

  const packages = useMemo(() => (config ? config.packages[category] || [] : []), [config, category]);
  const pkg = useMemo(() => packages.find((p: any) => p.id === pkgId), [packages, pkgId]);

  // reset package + fields when category changes
  useEffect(() => {
    if (packages.length) {
      setPkgId(packages[0].id);
    }
  }, [category, config]);

  // sensible default fields per package
  useEffect(() => {
    if (!pkg) return;
    const f: any = {};
    if (pkg.type === "rental") { f.rentalPeriod = "Daily"; f.quantity = 1; }
    if (pkg.type === "hourly") f.hours = pkg.minHours || 1;
    if (pkg.type === "perMile" || pkg.type === "perMileDrops") f.miles = 10;
    if (pkg.type === "daily") f.days = 1;
    if (pkg.type === "contract") f.months = 3;
    setFields(f);
  }, [pkgId]);

  // live quote
  useEffect(() => {
    if (!category || !pkgId) return;
    getQuote(category, pkgId, fields).then(setQuote).catch(() => setQuote(null));
  }, [category, pkgId, fields]);

  const setField = (k: string, v: any) => setFields((p: any) => ({ ...p, [k]: v }));
  const allPolicies = policies.terms && policies.privacy && policies.insurance && policies.accuracy;
  const deposit = quote ? +(quote.total * 0.3).toFixed(2) : 0;

  const submit = async () => {
    if (!allPolicies) return toast.show("Please accept all policies", "error");
    if (!profile?.phone) return toast.show("Add a phone number in your account first", "error");
    setSubmitting(true);
    try {
      const booking = await createBooking({
        customerName: profile.name, email: profile.email, phone: profile.phone,
        category, packageId: pkgId, fields,
        bookingDate: date, timeSlot: slot, pickup, dropoff, notes,
        paymentChoice: "Pay online",
        termsAccepted: true, privacyAccepted: true, insuranceAccepted: true, accuracyAccepted: true,
      });
      toast.show("Booking created", "success");
      router.replace(`/(customer)/booking/${booking.id}`);
    } catch (e: any) {
      toast.show(e.message || "Could not create booking", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!config) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Book" /><Loader label="Loading services..." /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Book a service" subtitle="Instant price · pay 30% deposit" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }} keyboardShouldPersistTaps="handled">
        <SectionTitle title="1. Choose a category" />
        <Segmented options={config.categories.map((c: string) => ({ key: c, label: c }))} value={category} onChange={setCategory} />

        <View style={{ height: spacing.lg }} />
        <SectionTitle title="2. Choose a package" />
        <View style={{ gap: spacing.sm }}>
          {packages.map((p: any) => (
            <Card key={p.id} flat onPress={() => setPkgId(p.id)} style={pkgId === p.id ? styles.pkgActive : undefined}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Ionicons name={pkgId === p.id ? "radio-button-on" : "radio-button-off"} size={20} color={pkgId === p.id ? colors.brand : colors.textMuted} />
                <Text style={styles.pkgName}>{p.name}</Text>
              </View>
            </Card>
          ))}
        </View>

        {pkg && (
          <>
            <View style={{ height: spacing.lg }} />
            <SectionTitle title="3. Details" />
            <Card>
              {pkg.type === "rental" && (
                <>
                  <Field label="Rental period">
                    <Segmented options={Object.keys(pkg.rates).map((k) => ({ key: k, label: k }))} value={fields.rentalPeriod || "Daily"} onChange={(k) => setField("rentalPeriod", k)} />
                  </Field>
                  <Field label="Quantity"><Stepper value={fields.quantity || 1} min={1} onChange={(n) => setField("quantity", n)} /></Field>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchLabel}>Excess waiver (£12/day)</Text>
                    <Switch value={!!fields.excessWaiver} onValueChange={(v) => setField("excessWaiver", v)} trackColor={{ true: colors.brand }} />
                  </View>
                  {fields.rentalPeriod === "Daily" && (
                    <Field label="Extra miles (£0.25/mi)"><Input value={String(fields.extraMiles || "")} onChangeText={(v) => setField("extraMiles", v.replace(/[^0-9]/g, ""))} keyboardType="number-pad" placeholder="0" /></Field>
                  )}
                </>
              )}
              {pkg.type === "hourly" && (
                <Field label={`Hours (min ${pkg.minHours})`}><Stepper value={fields.hours || pkg.minHours} min={pkg.minHours} onChange={(n) => setField("hours", n)} /></Field>
              )}
              {(pkg.type === "perMile" || pkg.type === "perMileDrops") && (
                <Field label={pkg.mileLabel || "Distance (miles)"}><Input value={String(fields.miles ?? "")} onChangeText={(v) => setField("miles", v.replace(/[^0-9]/g, ""))} keyboardType="number-pad" placeholder="10" /></Field>
              )}
              {pkg.type === "perMileDrops" && (
                <Field label="Extra drops"><Stepper value={fields.extraDrops || 0} min={0} onChange={(n) => setField("extraDrops", n)} /></Field>
              )}
              {pkg.type === "daily" && <Field label="Days"><Stepper value={fields.days || 1} min={1} onChange={(n) => setField("days", n)} /></Field>}
              {pkg.type === "contract" && <Field label="Months (min 3)"><Stepper value={fields.months || 3} min={3} onChange={(n) => setField("months", n)} /></Field>}
              <Field label="Stairs (flights, £25 each)"><Stepper value={fields.stairs || 0} min={0} onChange={(n) => setField("stairs", n)} /></Field>
            </Card>

            <View style={{ height: spacing.lg }} />
            <SectionTitle title="4. Date & time" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
              {DAYS.map((d) => (
                <Pressable key={d.iso} onPress={() => setDate(d.iso)} style={[styles.day, date === d.iso && styles.dayActive]}>
                  <Text style={[styles.dayW, date === d.iso && { color: "#fff" }]}>{d.weekday}</Text>
                  <Text style={[styles.dayD, date === d.iso && { color: "#fff" }]}>{d.day}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={{ height: spacing.md }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
              {config.timeSlots.map((s: string) => (
                <Chip key={s} label={s.split(" ")[0]} active={slot === s} onPress={() => setSlot(s)} />
              ))}
            </ScrollView>

            <View style={{ height: spacing.lg }} />
            <SectionTitle title="5. Locations & notes" />
            <Field label="Pickup"><Input value={pickup} onChangeText={setPickup} placeholder="Pickup address / postcode" leftIcon="location" /></Field>
            <AddressPicker onPick={setPickup} testID="pick-pickup" />
            <Field label="Drop-off"><Input value={dropoff} onChangeText={setDropoff} placeholder="Drop-off address / postcode" leftIcon="flag" /></Field>
            <AddressPicker onPick={setDropoff} testID="pick-dropoff" />
            <Field label="Notes (optional)"><Input value={notes} onChangeText={setNotes} placeholder="Items, access details…" multiline style={{ height: 72, textAlignVertical: "top" }} /></Field>

            {quote && (
              <Card style={{ marginTop: spacing.sm }}>
                {quote.breakdown?.map((b: any, i: number) => (
                  <View key={i} style={styles.brk}><Text style={styles.brkLabel}>{b.label}</Text><Text style={styles.brkVal}>{gbp(b.amount)}</Text></View>
                ))}
                <View style={styles.brk}><Text style={styles.brkLabel}>VAT (20%)</Text><Text style={styles.brkVal}>{gbp(quote.vat)}</Text></View>
                <View style={[styles.brk, { borderTopWidth: 1, borderTopColor: colors.divider, marginTop: 4, paddingTop: 8 }]}>
                  <Text style={styles.total}>Total</Text><Text style={styles.total}>{gbp(quote.total)}</Text>
                </View>
                <Text style={styles.deposit}>30% deposit to confirm: {gbp(deposit)}</Text>
              </Card>
            )}

            <View style={{ height: spacing.lg }} />
            <SectionTitle title="6. Confirm & agree" />
            <Card flat>
              <Checkbox checked={policies.terms} label="I accept the Terms of Service" onToggle={() => setPolicies((p) => ({ ...p, terms: !p.terms }))} testID="pol-terms" />
              <Checkbox checked={policies.privacy} label="I accept the Privacy Policy" onToggle={() => setPolicies((p) => ({ ...p, privacy: !p.privacy }))} testID="pol-privacy" />
              <Checkbox checked={policies.insurance} label="I understand the insurance terms" onToggle={() => setPolicies((p) => ({ ...p, insurance: !p.insurance }))} testID="pol-insurance" />
              <Checkbox checked={policies.accuracy} label="My details are accurate" onToggle={() => setPolicies((p) => ({ ...p, accuracy: !p.accuracy }))} testID="pol-accuracy" />
            </Card>

            <View style={{ height: spacing.lg }} />
            <Button title="Create booking" icon="checkmark-circle" variant="success" onPress={submit} loading={submitting} disabled={!allPolicies} testID="create-booking" />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pkgActive: { borderColor: colors.brand, borderWidth: 1.5 },
  pkgName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, flex: 1 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  switchLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  day: { width: 60, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center" },
  dayActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  dayW: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSecondary },
  dayD: { fontFamily: fonts.display, fontSize: 18, color: colors.text, marginTop: 2 },
  brk: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 3 },
  brkLabel: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, flex: 1 },
  brkVal: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  total: { fontFamily: fonts.display, fontSize: 17, color: colors.text },
  deposit: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, marginTop: spacing.sm },
  check: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  checkBox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  checkLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, flex: 1 },
});
