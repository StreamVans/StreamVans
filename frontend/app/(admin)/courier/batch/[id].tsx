import React, { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, Field, Input, Loader, Stepper } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { ParcelRow, RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { courierAddParcel, courierBatch, courierBatchParcels, courierBuildRoutes, courierImportCsv, courierScan } from "@/src/api/courier";
import { SCAN_RESULT, fmtDate, statusMeta } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const SCAN_MODES: { key: string; label: string; hint: string }[] = [
  { key: "receive", label: "Receive", hint: "Scan every parcel as it comes off the partner's vehicle" },
  { key: "sort", label: "Sort", hint: "Scan to confirm the parcel into its postcode area" },
  { key: "load", label: "Load", hint: "Scan parcels onto the driver's van" },
  { key: "return", label: "Return", hint: "Scan failed parcels coming back to the depot" },
];

/** Admin → batch detail: import manifest, scan parcels in, build driver rounds, browse parcels. */
export default function BatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [batch, setBatch] = useState<any | null>(null);
  const [parcels, setParcels] = useState<any[]>([]);
  const [filter, setFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  // scanning
  const [scanMode, setScanMode] = useState("receive");
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);
  const [recent, setRecent] = useState<any[]>([]);
  // import / add
  const [importOpen, setImportOpen] = useState(false);
  const [csv, setCsv] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [add, setAdd] = useState({ barcode: "", recipient: "", address: "", postcode: "", phone: "", notes: "" });
  const [routesOpen, setRoutesOpen] = useState(false);
  const [maxPer, setMaxPer] = useState(40);

  const load = useCallback(() => {
    if (!id) return;
    courierBatch(id).then(setBatch).catch(() => toast.show("Could not load batch", "error"));
  }, [id, toast]);
  usePolling(load, 20000);

  useEffect(() => {
    if (!id) return;
    courierBatchParcels(id, { status: filter || undefined, q: search || undefined }).then(setParcels).catch(() => {});
  }, [id, filter, search, batch]);

  if (!batch) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Batch" back onBack={() => router.back()} /><Loader /></View>;
  const c = batch.counts || {};
  const waiting = (c.received || 0) + (c.sorted || 0);

  const onScan = async (code: string) => {
    try {
      const r = await courierScan(batch.id, code, scanMode);
      const meta = SCAN_RESULT[r.result] || SCAN_RESULT.error;
      const tone = r.result === "error" ? "error" : r.result === "duplicate" ? "warn" : r.result === "unexpected" ? "info" : "ok";
      setScanStatus({ code, tone, text: `${meta.label} · ${r.message}${r.parcel?.areaCode ? ` · ${r.parcel.areaCode}` : ""}` });
      setRecent((x) => [{ code, result: r.result, at: Date.now(), parcel: r.parcel }, ...x].slice(0, 8));
      load();
    } catch (e: any) {
      setScanStatus({ code, tone: "error", text: e.message || "Scan rejected." });
    }
  };

  const doImport = async () => {
    if (!csv.trim()) return toast.show("Paste CSV text or pick a file first", "error");
    setBusy(true);
    try {
      const r = await courierImportCsv(batch.id, csv);
      toast.show(`Imported ${r.imported} parcel(s)${r.skipped ? `, ${r.skipped} duplicate/blank skipped` : ""}`, "success");
      setImportOpen(false); setCsv(""); load();
    } catch (e: any) { toast.show(e.message || "Import failed", "error"); }
    finally { setBusy(false); }
  };

  const pickCsv = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ["text/csv", "text/comma-separated-values", "text/plain", "*/*"], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const a: any = res.assets[0];
      const text = a.file && typeof a.file.text === "function" ? await a.file.text() : await (await fetch(a.uri)).text();
      setCsv(text);
      toast.show(`Loaded ${a.name || "file"} — review and import`, "success");
    } catch { toast.show("Could not read that file — paste the CSV text instead", "error"); }
  };

  const doAdd = async () => {
    if (!add.barcode.trim()) return toast.show("Barcode is required", "error");
    setBusy(true);
    try { await courierAddParcel(batch.id, add); toast.show(`${add.barcode.toUpperCase()} added`, "success"); setAddOpen(false); setAdd({ barcode: "", recipient: "", address: "", postcode: "", phone: "", notes: "" }); load(); }
    catch (e: any) { toast.show(e.message || "Could not add parcel", "error"); }
    finally { setBusy(false); }
  };

  const doBuild = async () => {
    setBusy(true);
    try { const r = await courierBuildRoutes(batch.id, maxPer); toast.show(`${r.created} route(s) built`, "success"); setRoutesOpen(false); load(); }
    catch (e: any) { toast.show(e.message || "Could not build routes", "error"); }
    finally { setBusy(false); }
  };

  const statusChips = ["", "expected", "received", "sorted", "allocated", "out_for_delivery", "delivered", "failed", "returned_to_depot"];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={batch.reference} subtitle={`${batch.partnerName} · ${fmtDate(batch.deliveryDate)} · ${batch.depotName || "Dundee Hub"}`} back onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Card style={{ marginBottom: spacing.md }} testID="batch-summary">
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
            <Text style={styles.cardTitle}>{c.total || 0} parcels</Text>
            <Badge label={batch.stageLabel} />
          </View>
          <View style={styles.countsRow}>
            {[["expected", "Expected"], ["received", "Received"], ["sorted", "Sorted"], ["allocated", "Allocated"], ["out_for_delivery", "Out"], ["delivered", "Delivered"], ["failed", "Failed"], ["returned_to_depot", "Returned"]].map(([k, l]) => (
              <View key={k} style={styles.count}>
                <Text style={[styles.countNum, { color: statusMeta(k).color }]}>{c[k] || 0}</Text>
                <Text style={styles.countLabel}>{l}</Text>
              </View>
            ))}
          </View>
          {c.unexpected ? <Text style={styles.warn}>⚠ {c.unexpected} parcel(s) scanned that weren&apos;t on the manifest</Text> : null}
        </Card>

        {/* Depot scanning */}
        <Card style={{ marginBottom: spacing.md }} testID="scan-card">
          <Text style={styles.cardTitle}>Depot scanning</Text>
          <ChipRow>
            {SCAN_MODES.map((m) => <Chip key={m.key} label={m.label} active={scanMode === m.key} onPress={() => setScanMode(m.key)} testID={`scan-mode-${m.key}`} />)}
          </ChipRow>
          <Text style={styles.hint}>{SCAN_MODES.find((m) => m.key === scanMode)?.hint}</Text>
          <Button title={`Start scanning (${SCAN_MODES.find((m) => m.key === scanMode)?.label})`} icon="barcode" onPress={() => { setScanStatus(null); setScanOpen(true); }} testID="scan-start" />
          {recent.length > 0 && (
            <View style={{ marginTop: spacing.md, gap: 4 }}>
              <Text style={styles.hint}>Recent scans</Text>
              {recent.map((r, i) => {
                const m = SCAN_RESULT[r.result] || SCAN_RESULT.error;
                return (
                  <View key={`${r.code}-${r.at}-${i}`} style={styles.recent} testID={`recent-scan-${i}`}>
                    <Ionicons name={m.icon as any} size={16} color={m.color} />
                    <Text style={styles.recentCode}>{r.code}</Text>
                    <Text style={[styles.recentLabel, { color: m.color }]}>{m.label}</Text>
                    {r.parcel?.areaCode ? <Text style={styles.recentArea}>{r.parcel.areaCode}</Text> : null}
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* Actions */}
        <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.md }}>
          <View style={{ flex: 1 }}><Button title="Import manifest" icon="cloud-upload" variant="outline" onPress={() => setImportOpen(true)} testID="batch-import" /></View>
          <View style={{ flex: 1 }}><Button title="Add parcel" icon="add" variant="outline" onPress={() => setAddOpen(true)} testID="batch-add-parcel" /></View>
        </View>
        <Button title={waiting ? `Build driver rounds (${waiting} waiting)` : "Build driver rounds"} icon="git-network" variant="success" disabled={!waiting} onPress={() => setRoutesOpen(true)} style={{ marginBottom: spacing.lg }} testID="batch-build-routes" />

        {/* Rounds */}
        <Text style={styles.section}>Rounds ({batch.rounds?.length || 0})</Text>
        {(batch.rounds || []).length === 0 ? <Text style={styles.muted}>No rounds yet — scan parcels in, then build driver rounds.</Text> : (batch.rounds || []).map((r: any) => (
          <Pressable key={r.id} onPress={() => router.push(`/(admin)/courier/round/${r.id}` as any)} testID={`round-${r.id}`}>
            <Card style={{ marginBottom: spacing.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <View style={styles.area}><Text style={styles.areaText}>{(r.areaCode || "RT").slice(0, 4)}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{r.partnerRouteId}</Text>
                  <Text style={styles.sub}>{r.parcelCount} parcels · {r.stopCount} stops · {r.driverName || "no driver yet"}</Text>
                  <Text style={styles.sub}>{r.progress?.delivered || 0} delivered · {r.progress?.failed || 0} failed</Text>
                </View>
                <RoundStageBadge stage={r.dispatchStage} />
              </View>
            </Card>
          </Pressable>
        ))}

        {/* Parcels */}
        <Text style={styles.section}>Parcels</Text>
        <Input value={search} onChangeText={setSearch} placeholder="Search barcode, name, postcode" leftIcon="search" autoCapitalize="characters" testID="parcel-search" />
        <ChipRow>
          {statusChips.map((s) => <Chip key={s || "all"} label={s ? statusMeta(s).label : "All"} active={filter === s} onPress={() => setFilter(s)} testID={`filter-${s || "all"}`} />)}
        </ChipRow>
        <Card>
          {parcels.length === 0 ? <Text style={styles.muted}>No parcels match.</Text> : parcels.map((p) => <ParcelRow key={p.id} parcel={p} onPress={() => router.push(`/(admin)/courier/parcel/${p.id}` as any)} />)}
        </Card>
      </ScrollView>

      <BarcodeScanner
        visible={scanOpen}
        title={`${SCAN_MODES.find((m) => m.key === scanMode)?.label} scan · ${batch.reference}`}
        hint={SCAN_MODES.find((m) => m.key === scanMode)?.hint}
        continuous
        status={scanStatus}
        onDetected={onScan}
        onClose={() => { setScanOpen(false); setScanStatus(null); }}
      />

      <Sheet visible={importOpen} onClose={() => setImportOpen(false)} title="Import partner manifest" testID="import-sheet">
        <Text style={styles.hint}>CSV with a header row. Recognised columns: barcode/tracking, recipient/name, address, postcode, phone, notes. Duplicates are skipped.</Text>
        {Platform.OS !== "web" || true ? <Button title="Pick CSV file" icon="document" variant="outline" onPress={pickCsv} style={{ marginVertical: spacing.sm }} testID="import-pick" /> : null}
        <Field label="Or paste CSV text">
          <TextInput
            value={csv}
            onChangeText={setCsv}
            multiline
            numberOfLines={6}
            placeholder={"barcode,recipient,address,postcode,phone,notes\nNLP200001,Jane Doe,5 Union St,DD1 4BS,07700900300,Leave in porch"}
            placeholderTextColor={colors.textMuted}
            style={styles.textarea}
            autoCapitalize="none"
            autoCorrect={false}
            testID="import-csv"
          />
        </Field>
        <Button title="Import parcels" icon="cloud-upload" onPress={doImport} loading={busy} testID="import-submit" />
      </Sheet>

      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title="Add a parcel" testID="add-parcel-sheet">
        <Field label="Barcode *"><Input value={add.barcode} onChangeText={(v) => setAdd({ ...add, barcode: v })} placeholder="Scan or type" autoCapitalize="characters" leftIcon="barcode" testID="add-barcode" /></Field>
        <Field label="Recipient"><Input value={add.recipient} onChangeText={(v) => setAdd({ ...add, recipient: v })} placeholder="Name" testID="add-recipient" /></Field>
        <Field label="Address"><Input value={add.address} onChangeText={(v) => setAdd({ ...add, address: v })} placeholder="Street address" testID="add-address" /></Field>
        <Field label="Postcode"><Input value={add.postcode} onChangeText={(v) => setAdd({ ...add, postcode: v })} placeholder="DD1 4JS" autoCapitalize="characters" testID="add-postcode" /></Field>
        <Field label="Phone"><Input value={add.phone} onChangeText={(v) => setAdd({ ...add, phone: v })} placeholder="07700 900000" keyboardType="phone-pad" testID="add-phone" /></Field>
        <Field label="Delivery notes"><Input value={add.notes} onChangeText={(v) => setAdd({ ...add, notes: v })} placeholder="Safe place, access, etc." testID="add-notes" /></Field>
        <Button title="Add parcel" icon="add" onPress={doAdd} loading={busy} testID="add-submit" />
      </Sheet>

      <Sheet visible={routesOpen} onClose={() => setRoutesOpen(false)} title="Build driver rounds" testID="build-routes-sheet">
        <Text style={styles.hint}>Parcels received/sorted at the depot are grouped by postcode area (e.g. DD1, DD5) into rounds you can assign to drivers.</Text>
        <Field label="Max parcels per round"><Stepper value={maxPer} onChange={setMaxPer} min={5} max={200} testID="max-per-round" /></Field>
        <Button title={`Build rounds for ${waiting} parcel(s)`} icon="git-network" variant="success" onPress={doBuild} loading={busy} testID="build-submit" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  cardTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginBottom: spacing.sm, lineHeight: 17 },
  warn: { fontFamily: fonts.medium, fontSize: 12, color: colors.accent, marginTop: spacing.sm },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.md },
  countsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  count: { width: "22%", flexGrow: 1, backgroundColor: colors.bg, borderRadius: radius.md, paddingVertical: spacing.sm, alignItems: "center" },
  countNum: { fontFamily: fonts.heading, fontSize: 18 },
  countLabel: { fontFamily: fonts.medium, fontSize: 10, color: colors.textSecondary, marginTop: 2 },
  recent: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 4 },
  recentCode: { fontFamily: fonts.heading, fontSize: 13, color: colors.text },
  recentLabel: { fontFamily: fonts.medium, fontSize: 12, flex: 1 },
  recentArea: { fontFamily: fonts.semibold, fontSize: 11, color: colors.textSecondary },
  area: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: "center", justifyContent: "center" },
  areaText: { fontFamily: fonts.heading, fontSize: 13, color: "#FFFFFF" },
  textarea: { minHeight: 130, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, fontFamily: fonts.regular, fontSize: 13, color: colors.text, backgroundColor: colors.surface, textAlignVertical: "top" },
});
