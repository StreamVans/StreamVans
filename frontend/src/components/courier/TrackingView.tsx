import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Card } from "@/src/components/ui";
import { SignatureView } from "@/src/components/courier/SignaturePad";
import { fmtDate, fmtDateTime, statusMeta } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const STEP_LABEL: Record<string, string> = { expected: "Booked in", received: "At depot", allocated: "Route planned", out_for_delivery: "Out for delivery", delivered: "Delivered" };

/** Public parcel tracking view (shared by the customer Track tab and the /track/[token] deep link). */
export function TrackingView({ data }: { data: any }) {
  const m = statusMeta(data.status);
  const steps: string[] = data.steps || [];
  const reached = (() => {
    if (data.status === "delivered") return steps.length - 1;
    if (["out_for_delivery", "failed"].includes(data.status)) return steps.indexOf("out_for_delivery");
    if (["allocated", "sorted"].includes(data.status)) return steps.indexOf("allocated");
    if (["received", "returned_to_depot", "damaged", "missing"].includes(data.status)) return steps.indexOf("received");
    return 0;
  })();
  const problem = ["failed", "damaged", "missing", "returned_to_depot", "returned_to_partner"].includes(data.status);

  return (
    <View testID="tracking-view">
      <Card style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={[styles.iconWrap, { backgroundColor: m.bg }]}><Ionicons name={m.icon as any} size={24} color={m.color} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.barcode} testID="tracking-barcode">{data.barcode}</Text>
            <Text style={styles.sub}>{data.partnerName} · {data.recipientHint ? `for ${data.recipientHint}` : ""} {data.postcodeHint ? `· ${data.postcodeHint}…` : ""}</Text>
          </View>
          <Badge label={data.statusLabel} color={m.color} bg={m.bg} />
        </View>
        <Text style={[styles.headline, problem && { color: colors.error }]} testID="tracking-status">
          {data.status === "delivered" ? "Delivered" : data.status === "out_for_delivery" ? "Out for delivery today" : data.status === "failed" ? `We tried to deliver — ${data.failReason || "no one was available"}` : data.statusLabel}
        </Text>
        <Text style={styles.sub}>
          {data.statusAt ? `Updated ${fmtDateTime(data.statusAt)}` : ""}{data.deliveryDate && data.status !== "delivered" ? ` · Planned for ${fmtDate(data.deliveryDate)}` : ""}
        </Text>
      </Card>

      <Card style={{ marginBottom: spacing.md }}>
        <View style={styles.steps}>
          {steps.map((s, i) => {
            const done = i <= reached && !(problem && i === reached && data.status !== "delivered");
            const current = i === reached;
            return (
              <View key={s} style={styles.step}>
                <View style={[styles.dot, done && { backgroundColor: colors.success, borderColor: colors.success }, current && problem && { backgroundColor: colors.error, borderColor: colors.error }]}>
                  {done ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : current && problem ? <Ionicons name="alert" size={12} color="#FFFFFF" /> : null}
                </View>
                <Text style={[styles.stepLabel, (done || current) && { color: colors.text, fontFamily: fonts.semibold }]}>{STEP_LABEL[s] || s}</Text>
              </View>
            );
          })}
        </View>
      </Card>

      {data.pod ? (
        <Card style={{ marginBottom: spacing.md }} testID="tracking-pod">
          <Text style={styles.cardTitle}>Proof of delivery</Text>
          <Text style={styles.sub}>{data.pod.label}{data.pod.signedBy ? ` · ${data.pod.signedBy}` : ""}{data.pod.at ? ` · ${fmtDateTime(data.pod.at)}` : ""}</Text>
          {data.pod.note ? <Text style={styles.note}>“{data.pod.note}”</Text> : null}
          {data.pod.signaturePaths?.length ? <View style={{ marginTop: spacing.sm }}><SignatureView paths={data.pod.signaturePaths} /></View> : null}
          {data.pod.photos?.length ? (
            <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm, flexWrap: "wrap" }}>
              {data.pod.photos.map((u: string) => <Image key={u} source={{ uri: u }} style={styles.photo} />)}
            </View>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <Text style={styles.cardTitle}>History</Text>
        {(data.timeline || []).slice().reverse().map((h: any, i: number) => (
          <View key={`${h.at}-${i}`} style={styles.tl}>
            <View style={[styles.tlDot, { backgroundColor: statusMeta(h.status).color }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.tlLabel}>{h.label}{h.note ? ` — ${h.note}` : ""}</Text>
              <Text style={styles.tlAt}>{fmtDateTime(h.at)}</Text>
            </View>
          </View>
        ))}
        {data.attempts > 1 ? <Text style={styles.sub}>{data.attempts} delivery attempts</Text> : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  iconWrap: { width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  barcode: { fontFamily: fonts.heading, fontSize: 16, color: colors.text, letterSpacing: 0.4 },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  headline: { fontFamily: fonts.display, fontSize: 20, color: colors.brandDark, marginTop: spacing.md },
  steps: { flexDirection: "row", justifyContent: "space-between" },
  step: { alignItems: "center", flex: 1, gap: 6 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  stepLabel: { fontFamily: fonts.regular, fontSize: 10, color: colors.textMuted, textAlign: "center" },
  cardTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginBottom: 4 },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, fontStyle: "italic", marginTop: spacing.xs },
  photo: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  tl: { flexDirection: "row", gap: spacing.sm, paddingVertical: 6, alignItems: "flex-start" },
  tlDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  tlLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  tlAt: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
});
