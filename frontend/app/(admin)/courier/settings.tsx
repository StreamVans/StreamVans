import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, Field, Input, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { courierDeleteArea, courierDeleteDepot, courierDeletePartner, courierSaveArea, courierSaveDepot, courierSavePartner, courierSettings } from "@/src/api/courier";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Kind = "partner" | "depot" | "area";

/** Admin → Courier Settings: partners, depots and delivery areas — with the setup checklist that gates batch creation. */
export default function CourierSettings() {
  const toast = useToast();
  const [s, setS] = useState<any | null>(null);
  const [sheet, setSheet] = useState<{ kind: Kind; item?: any } | null>(null);
  const [form, setForm] = useState<any>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { courierSettings().then(setS).catch(() => toast.show("Could not load settings", "error")); }, [toast]);
  usePolling(load, 30000);

  if (!s) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Courier settings" back onBack={() => router.back()} /><Loader /></View>;
  const c = s.checklist;

  const open = (kind: Kind, item?: any) => {
    setSheet({ kind, item });
    setForm(kind === "partner" ? { name: item?.name || "", code: item?.code || "", contactEmail: item?.contactEmail || "", accountRef: item?.accountRef || "", rateNote: item?.rateNote || "" }
      : kind === "depot" ? { name: item?.name || "", address: item?.address || "", postcode: item?.postcode || "" }
        : { name: item?.name || "", postcodes: (item?.postcodes || []).join(", "), depotId: item?.depotId || s.depots[0]?.id || "" });
  };
  const save = async () => {
    if (!sheet) return;
    setBusy(true);
    try {
      if (sheet.kind === "partner") await courierSavePartner(form, sheet.item?.id);
      else if (sheet.kind === "depot") await courierSaveDepot(form, sheet.item?.id);
      else await courierSaveArea({ name: form.name, postcodes: String(form.postcodes).split(/[,\s;]+/).filter(Boolean), depotId: form.depotId }, sheet.item?.id);
      toast.show("Saved", "success"); setSheet(null); load();
    } catch (e: any) { toast.show(e.message || "Could not save", "error"); }
    finally { setBusy(false); }
  };
  const remove = (kind: Kind, item: any) => {
    const hint = kind === "partner" ? "Partners with batches can't be removed." : kind === "depot" ? "Depots with open batches can't be removed." : "Routes already built keep their zone.";
    confirmAction(`Remove ${item.name}?`, hint, async () => {
      try { await (kind === "partner" ? courierDeletePartner(item.id) : kind === "depot" ? courierDeleteDepot(item.id) : courierDeleteArea(item.id)); toast.show("Removed", "success"); load(); }
      catch (e: any) { toast.show(e.message || "Could not remove", "error"); }
    }, "Remove");
  };

  const Check = ({ ok, label, hint }: { ok: boolean; label: string; hint: string }) => (
    <View style={styles.check}>
      <Ionicons name={ok ? "checkmark-circle" : "ellipse-outline"} size={22} color={ok ? colors.success : colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.checkLabel, ok && { color: colors.text }]}>{label}</Text>
        {!ok ? <Text style={styles.sub}>{hint}</Text> : null}
      </View>
    </View>
  );

  const Section = ({ kind, title, items, render }: { kind: Kind; title: string; items: any[]; render: (x: any) => React.ReactNode }) => (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.lg, marginBottom: spacing.sm }}>
        <Text style={styles.section}>{title} ({items.length})</Text>
        <Pressable onPress={() => open(kind)} hitSlop={8} style={styles.add} testID={`settings-add-${kind}`}><Ionicons name="add" size={16} color={colors.brand} /><Text style={styles.addText}>Add</Text></Pressable>
      </View>
      <Card>
        {items.length === 0 ? <Text style={styles.sub}>None yet.</Text> : items.map((x, i) => (
          <View key={x.id} style={[styles.row, i === items.length - 1 && { borderBottomWidth: 0 }]} testID={`settings-${kind}-${x.id}`}>
            <View style={{ flex: 1 }}>{render(x)}</View>
            <Pressable onPress={() => open(kind, x)} hitSlop={8} style={styles.iconBtn} testID={`edit-${kind}-${x.id}`}><Ionicons name="create-outline" size={20} color={colors.brand} /></Pressable>
            <Pressable onPress={() => remove(kind, x)} hitSlop={8} style={styles.iconBtn} testID={`delete-${kind}-${x.id}`}><Ionicons name="trash-outline" size={20} color={colors.error} /></Pressable>
          </View>
        ))}
      </Card>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Courier settings" subtitle="Partners · depots · delivery areas" back onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Card testID="settings-checklist" style={c.ready ? { borderColor: colors.success, borderWidth: 1 } : { borderColor: colors.warning, borderWidth: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
            <Text style={styles.cardTitle}>Setup checklist</Text>
            <Badge label={c.ready ? "Ready for batches" : "Incomplete"} color={c.ready ? colors.success : colors.warning} bg={c.ready ? colors.successTint : colors.warningTint} icon={c.ready ? "checkmark-done" : "alert"} />
          </View>
          <Check ok={c.partners > 0} label="At least one logistics partner" hint="Who you deliver for (e.g. Northline Parcels). Each batch belongs to a partner." />
          <Check ok={c.depots > 0} label="A depot / collection hub" hint="Where parcels are received and sorted." />
          <Check ok={c.areas > 0} label="Delivery areas with postcodes" hint="Postcode prefixes (DD1, DD2 …) grouped into the zones your rounds cover." />
          {!c.ready ? <Text style={styles.warn}>{c.message}</Text> : <Text style={styles.sub}>Batches, scanning and route building are unlocked.</Text>}
        </Card>

        <Section kind="partner" title="Logistics partners" items={s.partners} render={(x) => (
          <>
            <Text style={styles.title}>{x.name} <Text style={styles.code}>{x.code}</Text></Text>
            <Text style={styles.sub}>{[x.accountRef && `Ref ${x.accountRef}`, x.contactEmail, x.rateNote].filter(Boolean).join(" · ") || "No account reference yet"}</Text>
          </>
        )} />
        <Section kind="depot" title="Depots" items={s.depots} render={(x) => (
          <>
            <Text style={styles.title}>{x.name}</Text>
            <Text style={styles.sub}>{[x.address, x.postcode].filter(Boolean).join(" · ") || "No address"}</Text>
          </>
        )} />
        <Section kind="area" title="Delivery areas" items={s.areas} render={(x) => (
          <>
            <Text style={styles.title}>{x.name}</Text>
            <Text style={styles.sub}>{(x.postcodes || []).join(", ")}{x.depotId ? ` · ${s.depots.find((d: any) => d.id === x.depotId)?.name || ""}` : ""}</Text>
          </>
        )} />
        <Text style={styles.footnote}>Rate agreements, parcel service types and driver eligibility rules are managed in the staff web portal (Phase 2 finance engine).</Text>
      </ScrollView>

      <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={`${sheet?.item ? "Edit" : "Add"} ${sheet?.kind === "partner" ? "partner" : sheet?.kind === "depot" ? "depot" : "delivery area"}`} testID="settings-sheet">
        {sheet?.kind === "partner" ? (
          <>
            <Field label="Partner name *"><Input value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="e.g. Northline Parcels" testID="f-name" /></Field>
            <Field label="Short code" hint="Used in batch & route references"><Input value={form.code} onChangeText={(v) => setForm({ ...form, code: v })} placeholder="NLP" autoCapitalize="characters" testID="f-code" /></Field>
            <Field label="Partner account reference"><Input value={form.accountRef} onChangeText={(v) => setForm({ ...form, accountRef: v })} placeholder="e.g. ACC-2041" testID="f-ref" /></Field>
            <Field label="Ops contact email"><Input value={form.contactEmail} onChangeText={(v) => setForm({ ...form, contactEmail: v })} placeholder="ops@partner.com" autoCapitalize="none" keyboardType="email-address" testID="f-email" /></Field>
            <Field label="Rate agreement note" hint="Estimate only — confirmed rates live in Finance (Phase 2)"><Input value={form.rateNote} onChangeText={(v) => setForm({ ...form, rateNote: v })} placeholder="e.g. £1.85 per parcel, £3 per stop" testID="f-rate" /></Field>
          </>
        ) : sheet?.kind === "depot" ? (
          <>
            <Field label="Depot name *"><Input value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="e.g. Dundee Hub" testID="f-name" /></Field>
            <Field label="Address"><Input value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} placeholder="Unit 4, Kingsway Industrial Estate" testID="f-address" /></Field>
            <Field label="Postcode"><Input value={form.postcode} onChangeText={(v) => setForm({ ...form, postcode: v })} placeholder="DD2 4XX" autoCapitalize="characters" testID="f-postcode" /></Field>
          </>
        ) : (
          <>
            <Field label="Area name *"><Input value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="e.g. Dundee West & Ferry" testID="f-name" /></Field>
            <Field label="Postcode prefixes *" hint="Comma-separated outward codes. DD covers all of DD; DD1 only DD1."><Input value={form.postcodes} onChangeText={(v) => setForm({ ...form, postcodes: v })} placeholder="DD1, DD2, DD5" autoCapitalize="characters" testID="f-postcodes" /></Field>
            <Field label="Served from depot">
              <ChipRow>{s.depots.map((d: any) => <Chip key={d.id} label={d.name} active={form.depotId === d.id} onPress={() => setForm({ ...form, depotId: d.id })} testID={`f-depot-${d.id}`} />)}</ChipRow>
            </Field>
          </>
        )}
        <Button title={sheet?.item ? "Save changes" : "Add"} icon="checkmark" onPress={save} loading={busy} testID="f-save" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  check: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", paddingVertical: 6 },
  checkLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  warn: { fontFamily: fonts.medium, fontSize: 12, color: colors.warning, marginTop: spacing.sm, lineHeight: 17 },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  add: { flexDirection: "row", alignItems: "center", gap: 2, backgroundColor: colors.brandTint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, minHeight: 32 },
  addText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.brand },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 52 },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  code: { fontFamily: fonts.semibold, fontSize: 11, color: colors.textMuted },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  footnote: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.lg, textAlign: "center", lineHeight: 17 },
});
