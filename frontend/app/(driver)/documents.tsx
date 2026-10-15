import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Field, Input } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { uploadDriverDocBase64 } from "@/src/api/client";
import { pickImage, takePhoto } from "@/src/utils/pickImage";
import { docStatusMeta, driverStatusMeta, formatDate } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const NEEDS_ACTION = ["missing", "rejected", "expired"];
const dateOk = (s: string) => !s || /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Driver → Documents: one row per required document with its review state
 *  (Missing · Submitted · Under review · Approved · Rejected · Expired) and a focused upload sheet. */
export default function DriverDocuments() {
  const toast = useToast();
  const { profile, refreshDriver } = useAuth();
  const [open, setOpen] = useState<any | null>(null);
  const [expiresAt, setExpiresAt] = useState("");
  const [uploading, setUploading] = useState(false);

  useFocusEffect(useCallback(() => { refreshDriver(); }, []));

  const checklist: any[] = profile?.checklist || [];
  const v = profile?.verification || {};
  const sm = driverStatusMeta(profile?.status);
  const actionNeeded = checklist.filter((d) => NEEDS_ACTION.includes(d.status));

  const openDoc = (d: any) => { setExpiresAt(d.doc?.expiresAt || ""); setOpen(d); };

  const upload = async (fromCamera: boolean) => {
    if (!open) return;
    if (open.expires && !dateOk(expiresAt)) return toast.show("Enter the expiry date as YYYY-MM-DD", "error");
    const img = fromCamera ? await takePhoto() : await pickImage();
    if (!img) return;
    setUploading(true);
    try {
      await uploadDriverDocBase64(open.key, img, `${open.key}.jpg`, expiresAt);
      toast.show(`${open.label} submitted for review`, "success");
      setOpen(null);
      refreshDriver();
    } catch (e: any) { toast.show(e.message || "Upload failed", "error"); }
    finally { setUploading(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Documents" subtitle="Verification checklist" back variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card testID="docs-summary">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sumTitle}>{v.approved ?? 0} of {v.requiredTotal ?? checklist.filter((d) => d.required).length} documents approved</Text>
              <Text style={styles.sumSub}>
                {profile?.status === "verified" ? "You're verified — keep documents in date to stay active."
                  : v.allApproved ? "All documents approved. The StreamVans team will complete your verification shortly."
                  : actionNeeded.length ? `${actionNeeded.length} document${actionNeeded.length === 1 ? "" : "s"} need${actionNeeded.length === 1 ? "s" : ""} your attention.`
                  : "Everything is submitted — we're reviewing your documents."}
              </Text>
            </View>
            <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${v.requiredTotal ? Math.round((100 * (v.approved || 0)) / v.requiredTotal) : 0}%` }]} /></View>
          {profile?.status === "rejected" && profile?.adminNote ? <Text style={styles.reject}>Reason: {profile.adminNote}</Text> : null}
        </Card>

        <Card>
          {checklist.map((d, i) => {
            const m = docStatusMeta(d.status);
            return (
              <Pressable key={d.key} onPress={() => openDoc(d)} style={[styles.row, i < checklist.length - 1 && styles.rowBorder]} accessibilityRole="button" accessibilityLabel={`${d.label}, ${m.label}`} testID={`doc-${d.key}`}>
                <View style={[styles.rowIcon, { backgroundColor: m.bg }]}><Ionicons name={m.icon as any} size={20} color={m.color} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.rowTitle}>{d.label}{d.required ? "" : " (optional)"}</Text>
                  <Text style={styles.rowSub} numberOfLines={2}>
                    {d.status === "rejected" && d.doc?.reason ? `Rejected: ${d.doc.reason}`
                      : d.status === "expired" ? `Expired ${formatDate(d.doc?.expiresAt)} — upload a new copy`
                      : d.status === "approved" && d.doc?.expiresAt ? `Valid until ${formatDate(d.doc.expiresAt)}`
                      : d.doc?.uploadedAt ? `Uploaded ${formatDate(d.doc.uploadedAt)}` : d.hint}
                  </Text>
                </View>
                <Badge label={m.label} color={m.color} bg={m.bg} />
              </Pressable>
            );
          })}
        </Card>

        <Text style={styles.note}>We check identity, driving licence, hire & reward, goods-in-transit and public liability insurance, MOT and vehicle photos. Only StreamVans staff can see your documents.</Text>
      </ScrollView>

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.label} testID="doc-sheet">
        {open ? (
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Badge label={docStatusMeta(open.status).label} color={docStatusMeta(open.status).color} bg={docStatusMeta(open.status).bg} icon={docStatusMeta(open.status).icon} />
              {open.doc?.uploadedAt ? <Text style={styles.rowSub}>Uploaded {formatDate(open.doc.uploadedAt)}</Text> : null}
            </View>
            {open.status === "rejected" && open.doc?.reason ? (
              <View style={styles.reasonBox}><Ionicons name="alert-circle" size={18} color={colors.error} /><Text style={styles.reasonText}>{open.doc.reason}</Text></View>
            ) : null}
            <Text style={styles.hint}>{open.hint}</Text>
            {open.expires ? (
              <Field label="Expiry date" hint="As printed on the document (YYYY-MM-DD)">
                <Input value={expiresAt} onChangeText={setExpiresAt} placeholder="2027-03-31" autoCapitalize="none" leftIcon="calendar" testID="doc-expiry" />
              </Field>
            ) : null}
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Button title={open.status === "missing" ? "Choose file" : "Upload new copy"} icon="image" variant="driver" onPress={() => upload(false)} loading={uploading} style={{ flex: 1 }} testID="doc-upload-file" />
              <Button title="Camera" icon="camera" variant="ghost" onPress={() => upload(true)} loading={uploading} full={false} testID="doc-upload-camera" />
            </View>
            {open.status === "approved" ? <Text style={styles.hint}>Already approved — only upload a new copy if this document has been renewed.</Text> : null}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  sumTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  sumSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 3, lineHeight: 18 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSubtle, overflow: "hidden", marginTop: spacing.md },
  fill: { height: 8, backgroundColor: colors.success },
  reject: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, minHeight: 60 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  reasonBox: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start", backgroundColor: colors.errorTint, borderRadius: radius.md, padding: spacing.md },
  reasonText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.text, lineHeight: 18 },
});
