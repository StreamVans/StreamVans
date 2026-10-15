import React, { useCallback, useState } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Field, Input, Loader, SectionTitle, Stars } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { usePolling } from "@/src/hooks/use-polling";
import { adminDriverDetail, adminReviewDocument, adminSetDriverStatus, adminSetFeatured, fileUrl, getToken } from "@/src/api/client";
import { docStatusMeta, driverStatusMeta, formatDate, gbp } from "@/src/utils/format";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type DocAction = { doc: any; status: "approved" | "rejected" | "under_review" } | null;
type AccountAction = "verify_exception" | "rejected" | "suspended" | null;

/** Admin → Driver detail: review each uploaded document (approve / under review / reject with reason) and only
 *  then grant the verified badge — or record an authorised exception with a reason. */
export default function AdminDriverDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [d, setD] = useState<any | null>(null);
  const [docAction, setDocAction] = useState<DocAction>(null);
  const [acct, setAcct] = useState<AccountAction>(null);
  const [reason, setReason] = useState("");
  const [expires, setExpires] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { adminDriverDetail(String(id)).then(setD).catch(() => {}); }, [id]);
  usePolling(load, 20000);

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.show(ok, "success"); setDocAction(null); setAcct(null); setReason(""); setExpires(""); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(false); }
  };

  const openFile = async (fileId: string) => {
    const token = await getToken();
    if (token) Linking.openURL(fileUrl(fileId, token));
  };

  if (!d) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Driver" back /><Loader /></View>;

  const sm = driverStatusMeta(d.status);
  const v = d.verification || {};
  const checklist: any[] = d.checklist || [];
  const canVerify = v.allApproved && d.status !== "verified";

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={d.name} subtitle={d.email} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card testID="driver-summary">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Stars rating={d.rating || 0} /><Text style={styles.meta}>{d.rating || 0} ({d.reviewCount || 0}) · {d.badge}</Text></View>
              <Text style={styles.meta}>{d.vehicleMakeModel || d.vehicleType || "—"}{d.vehicleReg ? ` · ${d.vehicleReg}` : ""}</Text>
              <Text style={styles.meta}>Coverage: {d.coverageArea || "—"} · {d.completedJobs || 0} jobs · {gbp(d.totalEarnings)} earned</Text>
            </View>
            <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, flexWrap: "wrap" }}>
            {d.phone ? <Button small full={false} title="Call" icon="call" variant="outline" onPress={() => Linking.openURL(`tel:${d.phone}`)} /> : null}
            {d.status === "verified" && <Button small full={false} title={d.featured ? "Unfeature" : "Feature"} icon="star" variant="ghost" onPress={() => run(() => adminSetFeatured(d.id, !d.featured), d.featured ? "Removed from featured" : "Featured")} />}
          </View>
          {d.adminNote ? <Text style={styles.note}>Staff note: {d.adminNote}</Text> : null}
          {d.verificationException ? <Text style={styles.note}>Manual exception by {d.verificationException.by} on {formatDate(d.verificationException.at)}: {d.verificationException.reason}</Text> : null}
          {!v.badgeConsistent ? <View style={styles.warn}><Ionicons name="alert-circle" size={18} color={colors.error} /><Text style={styles.warnText}>Verified badge is showing but not every required document is approved and no exception is recorded.</Text></View> : null}
        </Card>

        <Card testID="driver-checklist">
          <SectionTitle title={`Documents · ${v.approved ?? 0}/${v.requiredTotal ?? checklist.length} approved`} />
          {checklist.map((row, i) => {
            const m = docStatusMeta(row.status);
            const reviewable = row.doc && ["submitted", "under_review", "expired"].includes(row.status);
            return (
              <View key={row.key} style={[styles.docRow, i < checklist.length - 1 && styles.docBorder]} testID={`doc-${row.key}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={[styles.docIcon, { backgroundColor: m.bg }]}><Ionicons name={m.icon as any} size={18} color={m.color} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.docTitle}>{row.label}{row.required ? "" : " (optional)"}</Text>
                    <Text style={styles.meta} numberOfLines={2}>
                      {row.doc ? `Uploaded ${formatDate(row.doc.uploadedAt)}${row.doc.expiresAt ? ` · expires ${formatDate(row.doc.expiresAt)}` : ""}${row.uploads > 1 ? ` · ${row.uploads} uploads` : ""}` : "Not uploaded yet"}
                      {row.status === "rejected" && row.doc?.reason ? `\nRejected: ${row.doc.reason}` : ""}
                      {row.status === "approved" && row.doc?.reviewedBy ? `\nApproved by ${row.doc.reviewedBy}` : ""}
                    </Text>
                  </View>
                  <Badge label={m.label} color={m.color} bg={m.bg} />
                </View>
                {row.doc ? (
                  <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm, flexWrap: "wrap" }}>
                    <Button small full={false} title="View" icon="eye" variant="ghost" onPress={() => openFile(row.doc.fileId)} testID={`doc-view-${row.key}`} />
                    {reviewable && <Button small full={false} title="Approve" icon="checkmark" variant="success" onPress={() => { setReason(""); setExpires(row.doc.expiresAt || ""); setDocAction({ doc: row, status: "approved" }); }} testID={`doc-approve-${row.key}`} />}
                    {reviewable && row.status !== "under_review" && <Button small full={false} title="Under review" icon="time" variant="outline" onPress={() => run(() => adminReviewDocument(d.id, row.doc.fileId, { status: "under_review" }), `${row.label} marked under review`)} testID={`doc-review-${row.key}`} />}
                    {reviewable && <Button small full={false} title="Reject" icon="close" variant="outline" onPress={() => { setReason(""); setDocAction({ doc: row, status: "rejected" }); }} testID={`doc-reject-${row.key}`} />}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>

        <Card testID="driver-decision">
          <SectionTitle title="Account decision" />
          <Text style={styles.meta}>{v.allApproved ? "Every required document is approved — the verified badge can be granted." : `Outstanding: ${(v.blockers || []).join(", ")}.`}</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, flexWrap: "wrap" }}>
            {d.status !== "verified" && canVerify && <Button small full={false} title="Mark verified" icon="shield-checkmark" variant="success" onPress={() => confirmAction("Verify driver", `Grant ${d.name} the verified badge? They can then bid on jobs and receive routes.`, () => run(() => adminSetDriverStatus(d.id, "verified"), "Driver verified"), "Verify", false)} testID="driver-verify" />}
            {d.status !== "verified" && !canVerify && <Button small full={false} title="Verify with exception" icon="shield-half" variant="outline" onPress={() => { setReason(""); setAcct("verify_exception"); }} testID="driver-verify-exception" />}
            {d.status !== "rejected" && d.status !== "verified" && <Button small full={false} title="Reject" icon="close-circle" variant="outline" onPress={() => { setReason(""); setAcct("rejected"); }} testID="driver-reject" />}
            {d.status === "verified" && <Button small full={false} title="Suspend" icon="pause-circle" variant="danger" onPress={() => { setReason(""); setAcct("suspended"); }} testID="driver-suspend" />}
            {(d.status === "suspended" || d.status === "rejected") && <Button small full={false} title="Reinstate as pending" icon="refresh" variant="ghost" onPress={() => run(() => adminSetDriverStatus(d.id, "pending", "Reinstated for re-review"), "Driver set to pending")} testID="driver-reinstate" />}
          </View>
          {(d.activeJobs?.length || d.activeRounds?.length) ? <Text style={styles.note}>Suspending flags {d.activeJobs?.length || 0} active job(s) and {d.activeRounds?.length || 0} route(s) for dispatch review.</Text> : null}
        </Card>

        {d.statusHistory?.length ? (
          <Card>
            <SectionTitle title="History" />
            {[...d.statusHistory].reverse().slice(0, 8).map((h: any, i: number) => (
              <View key={i} style={styles.hist}>
                <Ionicons name="ellipse" size={8} color={colors.brand} style={{ marginTop: 6 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.docTitle}>{driverStatusMeta(h.status).label}{h.by ? ` · ${h.by}` : ""}</Text>
                  <Text style={styles.meta}>{formatDate(h.at)}{h.reason ? ` — ${h.reason}` : ""}</Text>
                </View>
              </View>
            ))}
          </Card>
        ) : null}
      </ScrollView>

      <Sheet visible={!!docAction} onClose={() => setDocAction(null)} title={docAction?.status === "approved" ? `Approve ${docAction.doc.label}` : `Reject ${docAction?.doc.label}`} testID="doc-sheet">
        {docAction ? (
          <View style={{ gap: spacing.md }}>
            {docAction.status === "approved" && docAction.doc.expires ? (
              <Field label="Expiry date" hint="YYYY-MM-DD — the document is flagged as expired after this date">
                <Input value={expires} onChangeText={setExpires} placeholder="2027-03-31" autoCapitalize="none" leftIcon="calendar" testID="doc-expiry" />
              </Field>
            ) : null}
            {docAction.status === "rejected" ? (
              <Field label="Reason (sent to the driver)">
                <Input value={reason} onChangeText={setReason} placeholder="e.g. photo is blurred — please re-upload the front of the licence" testID="doc-reason" />
              </Field>
            ) : <Text style={styles.meta}>The driver is notified that this document is approved.</Text>}
            <Button
              title={docAction.status === "approved" ? "Approve document" : "Reject document"}
              icon={docAction.status === "approved" ? "checkmark-circle" : "close-circle"}
              variant={docAction.status === "approved" ? "success" : "danger"}
              loading={busy}
              disabled={docAction.status === "rejected" && !reason.trim()}
              onPress={() => run(() => adminReviewDocument(d.id, docAction.doc.doc.fileId, { status: docAction.status, reason: reason.trim(), expiresAt: expires.trim() }), `${docAction.doc.label} ${docAction.status}`)}
              testID="doc-confirm"
            />
          </View>
        ) : null}
      </Sheet>

      <Sheet visible={!!acct} onClose={() => setAcct(null)} title={acct === "verify_exception" ? "Verify with exception" : acct === "rejected" ? "Reject application" : "Suspend driver"} testID="acct-sheet">
        <View style={{ gap: spacing.md }}>
          <Text style={styles.meta}>
            {acct === "verify_exception" ? `Not all documents are approved (${(v.blockers || []).join(", ")}). Record who authorised this and why — it is stored against the driver.`
              : acct === "rejected" ? "The driver is notified with your reason and cannot bid or receive routes."
              : "New work is blocked immediately; existing assignments are flagged for dispatch review. The driver is notified with your reason."}
          </Text>
          <Field label="Reason (required)">
            <Input value={reason} onChangeText={setReason} placeholder={acct === "verify_exception" ? "e.g. insurance certificate verified by phone with insurer" : "Reason"} testID="acct-reason" />
          </Field>
          <Button
            title={acct === "verify_exception" ? "Verify driver" : acct === "rejected" ? "Reject driver" : "Suspend driver"}
            icon={acct === "verify_exception" ? "shield-checkmark" : acct === "rejected" ? "close-circle" : "pause-circle"}
            variant={acct === "verify_exception" ? "success" : "danger"}
            loading={busy}
            disabled={!reason.trim()}
            onPress={() => run(() => adminSetDriverStatus(d.id, acct === "verify_exception" ? "verified" : String(acct), reason.trim(), acct === "verify_exception"), acct === "verify_exception" ? "Driver verified (exception recorded)" : `Driver ${acct}`)}
            testID="acct-confirm"
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  note: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 17 },
  warn: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", backgroundColor: colors.errorTint, borderRadius: radius.md, padding: spacing.md, marginTop: spacing.md },
  warnText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text, lineHeight: 18 },
  docRow: { paddingVertical: spacing.md },
  docBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  docIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  docTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  hist: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.xs },
});
