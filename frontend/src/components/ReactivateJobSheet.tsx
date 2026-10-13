import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Button, Field, Input, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { adminReactivateJob, adminReactivationCheck } from "@/src/api/client";
import { gbp } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Admin job reactivation (spec §5): review authorisation, date, payment & assignments → reactivate → drivers are pushed. */
export function ReactivateJobSheet({ job, visible, onClose, onDone }: { job: any | null; visible: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [check, setCheck] = useState<any | null>(null);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [authorised, setAuthorised] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible || !job) return;
    setCheck(null); setNote(""); setAuthorised(false);
    adminReactivationCheck(job.id).then((c) => { setCheck(c); setDate(c.date && c.date >= c.today ? c.date : ""); }).catch((e) => toast.show(e.message, "error"));
  }, [visible, job?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!job) return;
    setBusy(true);
    try {
      const r = await adminReactivateJob(job.id, { date, note, customerAuthorised: authorised });
      toast.show(`Job reactivated — ${r.notifiedDrivers} driver(s) notified`, "success");
      onDone();
    } catch (e: any) { toast.show(e.message || "Could not reactivate", "error"); }
    finally { setBusy(false); }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Reactivate job" testID="reactivate-sheet">
      {!check ? <Loader /> : (
        <>
          <Text style={styles.title}>{job?.jobType} <Text style={styles.sub}>· {job?.id}</Text></Text>
          <Text style={styles.sub}>{check.customerName || "Customer"}{check.customerEmail ? ` · ${check.customerEmail}` : ""} · was {check.status}{check.expired ? " (expired)" : ""}</Text>
          <View style={{ flexDirection: "row", gap: 6, marginVertical: spacing.sm, flexWrap: "wrap" }}>
            <Badge label={`Payment: ${check.paymentStatus || "pending"}`} />
            <Badge label={check.acceptedAmount ? `Agreed ${gbp(check.acceptedAmount)}` : `Budget ${check.budget || "—"}`} color={colors.textSecondary} bg={colors.surfaceSubtle} />
            {check.assignedDriverId ? <Badge label="Driver assigned" color={colors.error} bg={colors.errorTint} /> : <Badge label="No driver" color={colors.success} bg={colors.successTint} />}
          </View>
          {check.blockers.map((b: string, i: number) => (
            <View key={i} style={[styles.row, { backgroundColor: colors.errorTint }]}><Ionicons name="close-circle" size={16} color={colors.error} /><Text style={[styles.rowText, { color: colors.error }]}>{b}</Text></View>
          ))}
          {check.warnings.map((w: string, i: number) => (
            <View key={i} style={[styles.row, { backgroundColor: colors.warningTint }]}><Ionicons name="alert-circle" size={16} color={colors.warning} /><Text style={styles.rowText}>{w}</Text></View>
          ))}
          {check.reactivations?.length ? <Text style={styles.sub}>Reactivated {check.reactivations.length} time(s) before — history is kept.</Text> : null}
          {check.eligible ? (
            <>
              <Field label="New job date (YYYY-MM-DD) *"><Input value={date} onChangeText={setDate} placeholder={check.today} testID="reactivate-date" /></Field>
              <Field label="Review note (audit)"><Input value={note} onChangeText={setNote} placeholder="e.g. Customer called, wants to go ahead next week" testID="reactivate-note" /></Field>
              <Pressable onPress={() => setAuthorised((a) => !a)} style={styles.checkRow} testID="reactivate-authorised">
                <Ionicons name={authorised ? "checkbox" : "square-outline"} size={22} color={authorised ? colors.success : colors.textMuted} />
                <Text style={styles.rowText}>Customer has authorised reactivation and the agreed payment</Text>
              </Pressable>
              <Text style={styles.sub}>Verified drivers get the push “Job Reactivated: Available Now” and the job returns to their feed. Previous bids are closed so nobody can accept a stale offer.</Text>
              <Button title="Reactivate & notify drivers" icon="refresh-circle" variant="success" onPress={submit} loading={busy} disabled={!authorised || !date} style={{ marginTop: spacing.md }} testID="reactivate-submit" />
            </>
          ) : null}
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  row: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", padding: spacing.sm, borderRadius: radius.md, marginBottom: 6 },
  rowText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, flex: 1 },
  checkRow: { flexDirection: "row", gap: spacing.sm, alignItems: "center", paddingVertical: spacing.sm, minHeight: 44 },
});
