import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Chip, ChipRow, EmptyState, Field, Input, KPICard, Loader, Segmented } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { ParcelRow } from "@/src/components/courier/ParcelBits";
import { courierBatches, courierCreateBatch, courierDashboard, courierExceptions, courierFeed, courierReturns, courierSearch, courierSettings } from "@/src/api/courier";
import { fmtDate, fmtDateTime, todayIso } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Seg = "today" | "batches" | "exceptions" | "returns";

/** Admin → Courier: depot operations hub (today's numbers, batches/manifests, exceptions, returns). */
export default function AdminCourier() {
  const toast = useToast();
  const [seg, setSeg] = useState<Seg>("today");
  const [dash, setDash] = useState<any>(null);
  const [batches, setBatches] = useState<any[] | null>(null);
  const [feed, setFeed] = useState<any[]>([]);
  const [exceptions, setExceptions] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<any[] | null>(null);
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ partnerId: "", depotId: "", deliveryDate: todayIso(), reference: "" });
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState<any | null>(null);

  const load = useCallback(() => {
    courierSettings().then(setSettings).catch(() => {});
    courierDashboard().then(setDash).catch(() => setDash(null));
    courierBatches().then(setBatches).catch(() => setBatches([]));
    courierFeed(12).then(setFeed).catch(() => {});
    courierExceptions().then(setExceptions).catch(() => {});
    courierReturns().then(setReturns).catch(() => {});
  }, []);
  usePolling(load, 15000);

  const search = async () => {
    if (!q.trim()) return setResults(null);
    try { setResults(await courierSearch(q)); } catch { setResults([]); }
  };

  const checklist = settings?.checklist;
  const openCreate = () => {
    if (checklist && !checklist.ready) { toast.show(checklist.message, "error"); router.push("/(admin)/courier/settings"); return; }
    setForm((f) => ({ ...f, partnerId: f.partnerId || settings?.partners?.[0]?.id || "", depotId: f.depotId || settings?.depots?.[0]?.id || "" }));
    setCreate(true);
  };
  const submitCreate = async () => {
    if (!form.partnerId) return toast.show("Choose a partner", "error");
    if (!form.deliveryDate.match(/^\d{4}-\d{2}-\d{2}$/)) return toast.show("Delivery date must be YYYY-MM-DD", "error");
    setBusy(true);
    try {
      const b = await courierCreateBatch(form);
      setCreate(false);
      toast.show(`Batch ${b.reference} created`, "success");
      router.push(`/(admin)/courier/batch/${b.id}` as any);
    } catch (e: any) { toast.show(e.message || "Could not create batch", "error"); }
    finally { setBusy(false); }
  };

  if (!dash || batches === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Parcels" /><Loader /></View>;
  const p = dash.parcels || {};

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Parcels" subtitle="Depot operations · batches & scanning" right={<Pressable onPress={openCreate} hitSlop={8} testID="courier-new-batch"><Ionicons name="add-circle" size={28} color="#FFFFFF" /></Pressable>} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {checklist && !checklist.ready ? (
          <Pressable onPress={() => router.push("/(admin)/courier/settings")} style={styles.setup} testID="courier-setup-banner">
            <Ionicons name="construct" size={20} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.setupTitle}>Finish courier setup</Text>
              <Text style={styles.setupText}>{checklist.message}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.warning} />
          </Pressable>
        ) : null}
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", marginBottom: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Input value={q} onChangeText={setQ} placeholder="Find a parcel — barcode, name or postcode" leftIcon="search" autoCapitalize="characters" onSubmitEditing={search} returnKeyType="search" testID="courier-search" />
          </View>
          <Button small full={false} title="Find" onPress={search} testID="courier-search-go" />
        </View>
        {results !== null && (
          <Card style={{ marginBottom: spacing.md }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={styles.cardTitle}>{results.length} result(s)</Text>
              <Pressable onPress={() => { setResults(null); setQ(""); }}><Text style={styles.link}>Clear</Text></Pressable>
            </View>
            {results.map((x) => <ParcelRow key={x.id} parcel={x} onPress={() => router.push(`/(admin)/courier/parcel/${x.id}` as any)} />)}
          </Card>
        )}

        <Segmented<Seg>
          options={[{ key: "today", label: "Today" }, { key: "batches", label: "Batches" }, { key: "exceptions", label: `Issues${exceptions.length ? ` (${exceptions.length})` : ""}` }, { key: "returns", label: `Returns${returns.length ? ` (${returns.length})` : ""}` }]}
          value={seg}
          onChange={setSeg}
          testID="courier-seg"
        />

        {seg === "today" && (
          <>
            <Text style={styles.section}>{fmtDate(dash.date)} · {dash.batches} batch(es)</Text>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Parcels today" value={dash.total} icon="cube" /></View>
              <View style={styles.cell}><KPICard label="Delivered" value={p.delivered || 0} icon="checkmark-circle" color={colors.success} bg={colors.successTint} hint={`${dash.successRate}% success`} /></View>
            </View>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Out for delivery" value={p.out_for_delivery || 0} icon="car" color={colors.accent} bg={colors.accentTint} /></View>
              <View style={styles.cell}><KPICard label="Awaiting routing" value={(p.received || 0) + (p.sorted || 0)} icon="git-branch" color={colors.brandBright} bg={colors.brandTint} /></View>
            </View>
            <View style={styles.grid}>
              <View style={styles.cell}><KPICard label="Attempted / failed" value={p.failed || 0} icon="alert-circle" color={colors.error} bg={colors.errorTint} /></View>
              <View style={styles.cell}><KPICard label="Rounds in progress" value={dash.rounds?.dispatched || 0} icon="navigate" color={colors.brandDark} bg={colors.surfaceSubtle} hint={`${dash.rounds?.awaiting_driver || 0} need a driver`} /></View>
            </View>
            <Text style={styles.section}>Live activity</Text>
            <Card>
              {feed.length === 0 ? <Text style={styles.muted}>No activity yet — create a batch to get started.</Text> : feed.map((e) => (
                <View key={e.id} style={styles.feedRow}>
                  <Ionicons name={e.kind === "status" ? "ellipse" : e.kind === "route" ? "navigate" : e.kind === "import" ? "cloud-upload" : "flag"} size={12} color={colors.brand} style={{ marginTop: 4 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.feedText}>{e.text}</Text>
                    <Text style={styles.feedMeta}>{fmtDateTime(e.at)}</Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}

        {seg === "batches" && (
          <>
            <Button title="New batch / manifest" icon="add" onPress={openCreate} style={{ marginVertical: spacing.md }} testID="courier-create-batch" />
            {batches.length === 0 ? <EmptyState icon="file-tray-outline" title="No batches yet" subtitle="Create a batch for a partner manifest, then import or scan parcels in." /> : batches.map((b) => (
              <Pressable key={b.id} onPress={() => router.push(`/(admin)/courier/batch/${b.id}` as any)} testID={`batch-${b.id}`}>
                <Card style={{ marginBottom: spacing.sm }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{b.reference} <Text style={styles.muted}>· {b.partnerName}</Text></Text>
                      <Text style={styles.sub}>{fmtDate(b.deliveryDate)} · {b.counts.total} parcels · {b.roundCount} rounds</Text>
                      <Text style={styles.sub}>{b.counts.delivered} delivered · {b.counts.failed} failed · {(b.counts.received || 0) + (b.counts.sorted || 0)} at depot · {b.counts.expected} expected</Text>
                    </View>
                    <View style={styles.stage}><Text style={styles.stageText}>{b.stageLabel}</Text></View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                  </View>
                </Card>
              </Pressable>
            ))}
          </>
        )}

        {seg === "exceptions" && (
          <Card style={{ marginTop: spacing.md }}>
            {exceptions.length === 0 ? <Text style={styles.muted}>No failed, damaged, missing or unexpected parcels. 🎉</Text> : exceptions.map((x) => <ParcelRow key={x.id} parcel={x} onPress={() => router.push(`/(admin)/courier/parcel/${x.id}` as any)} />)}
          </Card>
        )}
        {seg === "returns" && (
          <Card style={{ marginTop: spacing.md }}>
            {returns.length === 0 ? <Text style={styles.muted}>Nothing waiting to go back to a partner.</Text> : returns.map((x) => (
              <View key={x.id}>
                <ParcelRow parcel={x} onPress={() => router.push(`/(admin)/courier/parcel/${x.id}` as any)} />
              </View>
            ))}
          </Card>
        )}
      </ScrollView>

      <Sheet visible={create} onClose={() => setCreate(false)} title="New batch" testID="create-batch-sheet">
        <Field label="Logistics partner *" hint="Add partners in Courier Settings">
          <ChipRow>{(settings?.partners || []).map((p: any) => <Chip key={p.id} label={p.name} active={form.partnerId === p.id} onPress={() => setForm({ ...form, partnerId: p.id })} testID={`batch-partner-${p.id}`} />)}</ChipRow>
        </Field>
        {(settings?.depots || []).length > 1 ? (
          <Field label="Depot">
            <ChipRow>{settings.depots.map((d: any) => <Chip key={d.id} label={d.name} active={form.depotId === d.id} onPress={() => setForm({ ...form, depotId: d.id })} testID={`batch-depot-${d.id}`} />)}</ChipRow>
          </Field>
        ) : null}
        <Field label="Delivery date (YYYY-MM-DD)">
          <Input value={form.deliveryDate} onChangeText={(v) => setForm({ ...form, deliveryDate: v })} placeholder={todayIso()} testID="batch-date" />
        </Field>
        <Field label="Manifest reference (optional)">
          <Input value={form.reference} onChangeText={(v) => setForm({ ...form, reference: v })} placeholder="e.g. NLP-2026-10-14" autoCapitalize="characters" testID="batch-reference" />
        </Field>
        <Button title="Create batch" icon="checkmark" onPress={submitCreate} loading={busy} testID="batch-submit" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.md },
  grid: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.md },
  cell: { flex: 1 },
  cardTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  stage: { backgroundColor: colors.brandTint, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  stageText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.brand },
  feedRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  feedText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  feedMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  setup: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.md },
  setupTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  setupText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 16 },
});
