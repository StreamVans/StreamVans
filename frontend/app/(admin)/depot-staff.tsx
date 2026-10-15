import React, { useCallback, useState } from "react";
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, EmptyState, Field, Input, Loader, Segmented } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { ReceiptRow } from "@/src/components/depot/ReceiptRow";
import { adminCreateDepotStaff, adminDepotStaff, adminPatchDepotStaff, adminReceivingLog, adminReceivingReport, adminVoidReceipt } from "@/src/api/depot";
import { fmtDate, fmtDateTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Tab = "accounts" | "log";
const shiftDay = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

/** Admin → Depot receiving staff: create/disable restricted receiving accounts, assign depots, review the receiving log and void mistakes (audited). */
export default function AdminDepotStaff() {
  const toast = useToast();
  const { session } = useAuth();
  const [tab, setTab] = useState<Tab>("accounts");
  const [data, setData] = useState<any | null>(null);
  const [log, setLog] = useState<any | null>(null);
  const [date, setDate] = useState<string>("");
  const [depotFilter, setDepotFilter] = useState("");
  const [sheet, setSheet] = useState<{ mode: "create" } | { mode: "edit"; item: any } | null>(null);
  const [form, setForm] = useState<any>({});
  const [voiding, setVoiding] = useState<any | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [reportText, setReportText] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);

  const openReport = async () => {
    setReportBusy(true);
    try {
      const r = await adminReceivingReport(date || undefined, depotFilter || undefined);
      setReportText(r.text);
    } catch (e: any) { toast.show(e.message || "Could not build the report", "error"); }
    finally { setReportBusy(false); }
  };

  const shareReport = async () => {
    if (!reportText) return;
    if (Platform.OS === "web") {
      try {
        if (typeof navigator !== "undefined" && (navigator as any).share) { await (navigator as any).share({ title: "Depot receiving report", text: reportText }); return; }
        await (navigator as any).clipboard.writeText(reportText);
        toast.show("Report copied to clipboard", "success");
      } catch { toast.show("Could not copy — select the text and copy it manually", "error"); }
      return;
    }
    try { await Share.share({ message: reportText, title: "Depot receiving report" }); }
    catch (e: any) { toast.show(e.message || "Share cancelled", "info"); }
  };

  const load = useCallback(() => {
    adminDepotStaff().then(setData).catch(() => toast.show("Could not load accounts", "error"));
    adminReceivingLog(date || undefined, depotFilter || undefined).then((l) => { setLog(l); if (!date) setDate(l.date); }).catch(() => {});
  }, [date, depotFilter, toast]);
  usePolling(load, 30000);

  const openCreate = () => { setForm({ name: "", email: "", password: "", depotId: data?.depots?.[0]?.id || "" }); setSheet({ mode: "create" }); };
  const openEdit = (item: any) => { setForm({ name: item.name, depotId: item.depotId, status: item.status, password: "" }); setSheet({ mode: "edit", item }); };

  const save = async () => {
    if (!sheet) return;
    setBusy(true);
    try {
      if (sheet.mode === "create") {
        await adminCreateDepotStaff({ name: form.name.trim(), email: form.email.trim(), password: form.password, depotId: form.depotId });
        toast.show("Receiving account created", "success");
      } else {
        await adminPatchDepotStaff(sheet.item.id, { name: form.name.trim(), depotId: form.depotId, status: form.status, ...(form.password ? { password: form.password } : {}) });
        toast.show("Account updated", "success");
      }
      setSheet(null); load();
    } catch (e: any) { toast.show(e.message || "Could not save", "error"); }
    finally { setBusy(false); }
  };

  const doVoid = async () => {
    if (!voiding) return;
    setBusy(true);
    try { await adminVoidReceipt(voiding.id, reason.trim()); toast.show("Receipt voided — parcel back to expected", "success"); setVoiding(null); setReason(""); load(); }
    catch (e: any) { toast.show(e.message || "Could not void", "error"); }
    finally { setBusy(false); }
  };

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Depot receiving staff" back onBack={() => router.back()} /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Depot receiving staff" subtitle="Restricted role · scan & receive only" back onBack={() => router.back()} />
      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <Segmented<Tab> options={[{ key: "accounts", label: `Accounts (${data.staff.length})` }, { key: "log", label: "Receiving log" }]} value={tab} onChange={setTab} testID="ds-tabs" />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        {tab === "accounts" ? (
          <>
            <Card style={{ backgroundColor: colors.brandTint }}>
              <Text style={styles.infoTitle}>What receiving staff can see</Text>
              <Text style={styles.info}>Only their own depot&rsquo;s parcels, with reference, partner, batch, postcode and sorting bay. No prices, payouts, drivers, customers, bids, routes or other depots — enforced on the server, not just hidden.</Text>
            </Card>
            <Button title="Add receiving account" icon="person-add" onPress={openCreate} testID="ds-add" />
            {data.staff.length === 0 ? <EmptyState icon="people-outline" title="No receiving accounts yet" subtitle="Create one for each warehouse team member and assign their depot." /> : null}
            {data.staff.map((s: any) => (
              <Card key={s.id} onPress={() => openEdit(s)} testID={`ds-${s.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <View style={[styles.avatar, s.status !== "active" && { backgroundColor: colors.textMuted }]}><Ionicons name="cube" size={20} color={colors.onBrand} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name} numberOfLines={1}>{s.name}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{s.email}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{s.depotName || s.depotId} · {s.lastLoginAt ? `last sign-in ${fmtDateTime(s.lastLoginAt)}` : "never signed in"}</Text>
                  </View>
                  <Badge label={s.status === "active" ? "Active" : "Disabled"} color={s.status === "active" ? colors.success : colors.textSecondary} bg={s.status === "active" ? colors.successTint : colors.surfaceSubtle} />
                </View>
              </Card>
            ))}
          </>
        ) : (
          <>
            <View style={styles.dateRow}>
              <Pressable onPress={() => setDate(shiftDay(date || log?.date, -1))} hitSlop={8} style={styles.dateBtn} accessibilityRole="button" accessibilityLabel="Previous day" testID="log-prev"><Ionicons name="chevron-back" size={20} color={colors.brandDark} /></Pressable>
              <Text style={styles.dateText}>{log?.date ? fmtDate(log.date) : "Today"}</Text>
              <Pressable onPress={() => setDate(shiftDay(date || log?.date, 1))} hitSlop={8} style={styles.dateBtn} accessibilityRole="button" accessibilityLabel="Next day" testID="log-next"><Ionicons name="chevron-forward" size={20} color={colors.brandDark} /></Pressable>
            </View>
            <ChipRow>
              <Chip label="All depots" active={!depotFilter} onPress={() => setDepotFilter("")} testID="log-depot-all" />
              {data.depots.map((d: any) => <Chip key={d.id} label={d.name} active={depotFilter === d.id} onPress={() => setDepotFilter(d.id)} testID={`log-depot-${d.id}`} />)}
            </ChipRow>
            {!log ? <Loader /> : (
              <>
                <Button title="Share end-of-day report" icon="share-social" variant="outline" onPress={openReport} loading={reportBusy} testID="log-report" />
                <View style={{ gap: spacing.sm }}>
                  {log.summary.filter((s: any) => !depotFilter || s.depotId === depotFilter).map((s: any) => (
                    <View key={s.depotId} style={styles.sum} testID={`log-sum-${s.depotId}`}>
                      <Text style={styles.sumName}>{s.depotName}</Text>
                      <Text style={styles.sumVal}><Text style={styles.sumBig}>{s.received}</Text> received · <Text style={styles.sumBig}>{s.sorted ?? 0}</Text> sorted · {s.staff} staff · {s.exceptions} exception{s.exceptions === 1 ? "" : "s"}{s.voided ? ` · ${s.voided} voided` : ""}</Text>
                    </View>
                  ))}
                </View>
                <Card testID="log-list">
                  {log.items.length === 0 ? <EmptyState icon="barcode-outline" title="No receiving activity" subtitle="Receipts recorded by depot staff on this date will appear here." /> : log.items.map((r: any, i: number) => (
                    <View key={r.id}>
                      <ReceiptRow receipt={r} last={i === log.items.length - 1 && r.status !== "received"} photoToken={session?.token} testID={`log-${r.id}`} />
                      {r.status === "received" ? (
                        <View style={[styles.actions, i === log.items.length - 1 && { borderBottomWidth: 0 }]}>
                          <Text style={styles.actionMeta}>{r.depotName} · {r.staffName}</Text>
                          <Pressable onPress={() => { setVoiding(r); setReason(""); }} hitSlop={8} style={styles.voidBtn} accessibilityRole="button" testID={`void-${r.id}`}><Ionicons name="backspace-outline" size={14} color={colors.error} /><Text style={styles.voidText}>Void</Text></Pressable>
                        </View>
                      ) : null}
                    </View>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>

      <Sheet visible={!!sheet} onClose={() => setSheet(null)} title={sheet?.mode === "create" ? "New receiving account" : "Edit receiving account"} testID="ds-sheet">
        <Field label="Full name *"><Input value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="e.g. Jamie Patel" testID="ds-name" /></Field>
        {sheet?.mode === "create" ? (
          <>
            <Field label="Work email *"><Input value={form.email} onChangeText={(v) => setForm({ ...form, email: v })} placeholder="jamie@streamvans.com" autoCapitalize="none" keyboardType="email-address" testID="ds-email" /></Field>
            <Field label="Temporary password *" hint="At least 8 characters. Share it securely — they can't change their role or depot."><Input value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} placeholder="••••••••" secureTextEntry testID="ds-password" /></Field>
          </>
        ) : (
          <>
            <Field label="Account status">
              <Segmented options={[{ key: "active", label: "Active" }, { key: "disabled", label: "Disabled" }]} value={form.status} onChange={(k) => setForm({ ...form, status: k })} testID="ds-status" />
            </Field>
            <Field label="Reset password" hint="Leave blank to keep the current password"><Input value={form.password} onChangeText={(v) => setForm({ ...form, password: v })} placeholder="New password (8+ characters)" secureTextEntry testID="ds-password" /></Field>
          </>
        )}
        <Field label="Assigned depot *" hint="Receiving staff only ever see this depot's parcels.">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {data.depots.map((d: any) => <Chip key={d.id} label={d.name} active={form.depotId === d.id} onPress={() => setForm({ ...form, depotId: d.id })} testID={`ds-depot-${d.id}`} />)}
          </View>
        </Field>
        <Button title={sheet?.mode === "create" ? "Create account" : "Save changes"} icon="checkmark" onPress={save} loading={busy} disabled={!form.name?.trim() || !form.depotId || (sheet?.mode === "create" && (!form.email?.trim() || (form.password || "").length < 8))} testID="ds-save" />
      </Sheet>

      <Sheet visible={!!voiding} onClose={() => setVoiding(null)} title="Void this receipt?" testID="void-sheet">
        <Text style={styles.voidCode}>{voiding?.barcode}</Text>
        <Text style={styles.info}>Received {voiding ? fmtDateTime(voiding.at) : ""} by {voiding?.staffName} at {voiding?.depotName}. Voiding puts the parcel back to &ldquo;expected&rdquo; and keeps this correction in the audit history.</Text>
        <Field label="Reason *"><Input value={reason} onChangeText={setReason} placeholder="e.g. wrong parcel scanned" autoFocus testID="void-reason" /></Field>
        <Button title="Void receipt" icon="backspace" variant="danger" onPress={doVoid} loading={busy} disabled={reason.trim().length < 3} testID="void-confirm" />
      </Sheet>

      <Sheet visible={reportText !== null} onClose={() => setReportText(null)} title="End-of-day receiving report" testID="report-sheet">
        <View style={styles.reportBox}>
          <Text style={styles.reportText} selectable testID="report-text">{reportText}</Text>
        </View>
        <Button title={Platform.OS === "web" ? "Copy report" : "Share report"} icon={Platform.OS === "web" ? "copy" : "share-social"} onPress={shareReport} testID="report-share" />
        <Text style={styles.info}>Per depot and per staff member: received, sorted, exceptions, voided and manifest completion. Figures only — no customer or financial data.</Text>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  infoTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.brandDark },
  info: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 18, marginTop: 4 },
  avatar: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  dateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, minHeight: 48, paddingHorizontal: spacing.xs },
  dateBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dateText: { fontFamily: fonts.heading, fontSize: 15, color: colors.brandDark },
  sum: { backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  sumName: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  sumVal: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  sumBig: { fontFamily: fonts.display, fontSize: 18, color: colors.brandDark },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  actionMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, flex: 1 },
  voidBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.errorTint },
  voidText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.error },
  voidCode: { fontFamily: fonts.display, fontSize: 20, color: colors.text, letterSpacing: 0.5, marginBottom: spacing.xs },
  reportBox: { backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  reportText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, lineHeight: 19 },
});
