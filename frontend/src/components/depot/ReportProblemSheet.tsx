import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button, Chip, Field, Input } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { PhotoAttach } from "@/src/components/PhotoAttach";
import { colors, fonts, spacing } from "@/src/theme/theme";

export const EXCEPTION_TYPES = [
  { id: "damaged", label: "Damaged parcel", icon: "warning" },
  { id: "unreadable_label", label: "Unreadable label", icon: "eye-off" },
  { id: "discrepancy", label: "Receiving discrepancy", icon: "help-circle" },
];

export type ReportSubmit = (type: string, note: string, alsoReceive: boolean, photo: string | null) => void;

/**
 * Report a receiving problem. When the scanned parcel can still be received, staff may "Report & receive"
 * (one receipt flagged with the exception) or "Report only". Without a receivable parcel (unknown barcode,
 * unreadable label) only a report is possible — never a new parcel record. An optional photo (camera or
 * system Photo Picker) goes to the supervisor with the report.
 */
export function ReportProblemSheet(props: {
  visible: boolean;
  barcode: string;
  canReceive: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: ReportSubmit;
}) {
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title="Report a problem" testID="report-sheet">
      {props.visible ? <ReportForm {...props} /> : null}
    </Sheet>
  );
}

/** Mounted fresh each time the sheet opens, so the form always starts clean for the current barcode. */
function ReportForm({ barcode, canReceive, busy, onSubmit }: { barcode: string; canReceive: boolean; busy: boolean; onSubmit: ReportSubmit }) {
  const [type, setType] = useState(barcode ? "damaged" : "unreadable_label");
  const [note, setNote] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const photo = photos[0] || null;

  return (
    <>
      <Text style={styles.code}>{barcode || "No readable barcode"}</Text>
      <Field label="What's wrong?">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {EXCEPTION_TYPES.map((t) => <Chip key={t.id} label={t.label} icon={t.icon} active={type === t.id} onPress={() => setType(t.id)} testID={`report-type-${t.id}`} />)}
        </View>
      </Field>
      <Field label="Notes for the supervisor" hint="e.g. box crushed on one corner · label torn · 2 parcels, manifest says 1">
        <Input value={note} onChangeText={setNote} placeholder="Describe what you found" multiline style={{ minHeight: 72, textAlignVertical: "top" }} testID="report-note" />
      </Field>
      <Field label="Photo (optional)" hint={type === "damaged" ? "A photo of the damage helps the supervisor and the partner claim" : "Show the label or the parcels in question"}>
        <PhotoAttach photos={photos} onChange={setPhotos} max={1} testID="report" />
      </Field>
      {canReceive ? (
        <>
          <Button title="Report & receive parcel" icon="checkmark-circle" onPress={() => onSubmit(type, note, true, photo)} loading={busy} testID="report-receive" />
          <Button title="Report only — don't receive" icon="flag" variant="outline" onPress={() => onSubmit(type, note, false, photo)} disabled={busy} style={{ marginTop: spacing.sm }} testID="report-only" />
        </>
      ) : (
        <Button title="Send report" icon="flag" variant="danger" onPress={() => onSubmit(type, note, false, photo)} loading={busy} testID="report-only" />
      )}
      <Text style={styles.hint}>Reports go to the depot supervisor. Nothing is marked delivered and no parcel record is created.</Text>
    </>
  );
}

const styles = StyleSheet.create({
  code: { fontFamily: fonts.heading, fontSize: 18, color: colors.brandDark, letterSpacing: 0.5, marginBottom: spacing.md },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.md, textAlign: "center", lineHeight: 17 },
});
