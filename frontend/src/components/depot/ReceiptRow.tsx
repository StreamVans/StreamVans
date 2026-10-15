import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge } from "@/src/components/ui";
import { fileUrl } from "@/src/api/client";
import { fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Visual meta for a receiving record (server receipt or local queued scan). */
export const RECEIPT_META: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  received: { label: "Received", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
  sorted: { label: "Sorted", color: colors.brand, bg: colors.brandTint, icon: "git-branch" },
  voided: { label: "Voided", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "remove-circle" },
  exception: { label: "Exception", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
  queued: { label: "Queued · not yet confirmed", color: colors.warning, bg: colors.warningTint, icon: "cloud-upload-outline" },
};

export function receiptMeta(r: any) {
  if (r.status === "exception") {
    if (r.result === "unknown") return { ...RECEIPT_META.exception, label: "Unknown barcode" };
    if (r.result === "other_depot") return { ...RECEIPT_META.exception, label: "Other depot" };
    return { ...RECEIPT_META.exception, label: r.exceptionLabel || "Exception" };
  }
  if (r.status === "sorted" && r.result === "received_sorted") return { ...RECEIPT_META.sorted, label: "Received & sorted" };
  return RECEIPT_META[r.status] || RECEIPT_META.exception;
}

/** One line of the daily receiving record: reference · time · status · sorting bay · exception · who.
 * `photoToken` (staff bearer) renders the exception photo thumbnail — only staff may fetch receiving photos. */
export function ReceiptRow({ receipt, last, showStaff = true, photoToken, testID }: { receipt: any; last?: boolean; showStaff?: boolean; photoToken?: string; testID?: string }) {
  const m = receiptMeta(receipt);
  const who = receipt.byMe ? "You" : receipt.staffName;
  const photoId = receipt.exception?.photoId;
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]} testID={testID}>
      <Ionicons name={m.icon as any} size={22} color={m.color} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.top}>
          <Text style={styles.code} numberOfLines={1}>{receipt.barcode}</Text>
          <Badge label={m.label} color={m.color} bg={m.bg} />
        </View>
        <Text style={styles.sub} numberOfLines={2}>
          {[receipt.sortingBay ? `Bay: ${receipt.sortingBay}` : null, receipt.postcode, receipt.partnerName].filter(Boolean).join(" · ") || "No parcel details"}
        </Text>
        {receipt.exception && receipt.status !== "exception" ? <Text style={styles.exc}>⚠ {receipt.exception.label || receipt.exceptionLabel}{receipt.exception.note ? ` — ${receipt.exception.note}` : ""}</Text> : null}
        {receipt.status === "exception" && receipt.exception?.note ? <Text style={styles.exc}>{receipt.exception.note}</Text> : null}
        {receipt.status === "voided" && receipt.corrections?.length ? <Text style={styles.exc}>Voided by supervisor — {receipt.corrections[receipt.corrections.length - 1].reason}</Text> : null}
        {photoId && photoToken ? <Image source={{ uri: fileUrl(photoId, photoToken) }} style={styles.photo} testID={`${testID || "receipt"}-photo`} /> : null}
        {photoId && !photoToken ? <Text style={styles.photoNote}>📷 Photo attached</Text> : null}
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.time}>{fmtTime(receipt.at)}</Text>
        {showStaff && who ? <Text style={[styles.who, receipt.byMe && { color: colors.brand }]} numberOfLines={1}>{who}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 56 },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" },
  code: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, letterSpacing: 0.4 },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  exc: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: 2 },
  photo: { width: 72, height: 72, borderRadius: radius.md, marginTop: spacing.xs, backgroundColor: colors.surfaceSubtle },
  photoNote: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 2 },
  time: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  who: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 2, maxWidth: 90 },
});
