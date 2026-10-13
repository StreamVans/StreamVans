import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Button } from "@/src/components/ui";
import { ROUND_STAGE, fmtTime, mapsUrl, statusMeta } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

export function ParcelStatusBadge({ status }: { status: string }) {
  const m = statusMeta(status);
  return <Badge label={m.label} color={m.color} bg={m.bg} icon={m.icon} />;
}

export function RoundStageBadge({ stage }: { stage: string }) {
  const m = ROUND_STAGE[stage] || { label: stage, color: colors.textSecondary, bg: colors.surfaceSubtle };
  return <Badge label={m.label} color={m.color} bg={m.bg} />;
}

/** Thin progress bar used on route headers. */
export function RouteProgress({ progress }: { progress: { total: number; delivered: number; failed: number; pending: number } }) {
  const done = progress.delivered + progress.failed;
  const pct = progress.total ? Math.round((100 * done) / progress.total) : 0;
  return (
    <View testID="route-progress">
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={styles.progText}>{done} of {progress.total} parcels done</Text>
        <Text style={styles.progText}>{progress.delivered} ✓ · {progress.failed} ✕ · {progress.pending} left</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

/** A delivery stop (one address, one or more parcels) in the driver route view. */
export function StopCard({
  stop,
  active,
  onDeliver,
  onFail,
}: {
  stop: any;
  active: boolean;
  onDeliver?: (parcel: any) => void;
  onFail?: (parcel: any) => void;
}) {
  const eta = stop.eta?.windowStart && stop.eta?.windowEnd ? `${fmtTime(stop.eta.windowStart)}–${fmtTime(stop.eta.windowEnd)}` : "";
  return (
    <View style={[styles.stop, stop.done && { opacity: 0.7 }]} testID={`route-stop-${stop.seq}`}>
      <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
        <View style={[styles.seq, stop.done && { backgroundColor: colors.successTint }]}>
          {stop.done ? <Ionicons name="checkmark" size={18} color={colors.success} /> : <Text style={styles.seqText}>{stop.seq}</Text>}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.recipient}>{stop.recipient || "Recipient"}</Text>
          <Text style={styles.address}>{stop.address || "—"}</Text>
          <Text style={styles.postcode}>{stop.postcode}</Text>
          {eta && !stop.done ? <Text style={styles.eta}>Customer expects {eta}</Text> : null}
        </View>
        <View style={{ gap: 6 }}>
          <Button small full={false} title="Navigate" icon="navigate" variant="outline" onPress={() => Linking.openURL(mapsUrl(stop.address, stop.postcode))} testID={`nav-${stop.seq}`} />
          {stop.phone ? <Button small full={false} title="Call" icon="call" variant="ghost" onPress={() => Linking.openURL(`tel:${stop.phone}`)} testID={`call-${stop.seq}`} /> : null}
        </View>
      </View>
      <View style={{ marginTop: spacing.sm, gap: 6 }}>
        {stop.parcels.map((p: any) => (
          <View key={p.id} style={styles.parcel} testID={`route-parcel-${p.id}`}>
            <Text style={styles.barcode}>{p.barcode}</Text>
            <ParcelStatusBadge status={p.status} />
            {p.notes ? <Text style={styles.note}>📝 {p.notes}</Text> : null}
            {active && ["allocated", "out_for_delivery"].includes(p.status) ? (
              <View style={{ flexDirection: "row", gap: 6, marginLeft: "auto" }}>
                <Pressable onPress={() => onDeliver?.(p)} style={[styles.miniBtn, { backgroundColor: colors.success }]} testID={`deliver-${p.id}`}>
                  <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                  <Text style={styles.miniText}>Deliver</Text>
                </Pressable>
                <Pressable onPress={() => onFail?.(p)} style={[styles.miniBtn, { backgroundColor: colors.error }]} testID={`fail-${p.id}`}>
                  <Ionicons name="close" size={14} color="#FFFFFF" />
                  <Text style={styles.miniText}>Fail</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Compact parcel list row (admin lists). */
export function ParcelRow({ parcel, onPress }: { parcel: any; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.row} testID={`parcel-row-${parcel.id}`}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <Text style={styles.barcode}>{parcel.barcode}</Text>
          <ParcelStatusBadge status={parcel.status} />
          {parcel.unexpected ? <Badge label="Not on manifest" color={colors.accent} bg={colors.accentTint} /> : null}
        </View>
        <Text style={styles.rowSub} numberOfLines={1}>{[parcel.recipient, parcel.address, parcel.postcode].filter(Boolean).join(" · ") || "No address yet"}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  progText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.surfaceSubtle, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.success },
  stop: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm },
  seq: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandDark, alignItems: "center", justifyContent: "center" },
  seqText: { fontFamily: fonts.heading, fontSize: 15, color: "#FFFFFF" },
  recipient: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  address: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  postcode: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, letterSpacing: 0.5, marginTop: 2 },
  eta: { fontFamily: fonts.semibold, fontSize: 11, color: colors.brand, marginTop: 4 },
  parcel: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap", backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm },
  barcode: { fontFamily: fonts.heading, fontSize: 13, color: colors.text, letterSpacing: 0.3 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, width: "100%" },
  miniBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.sm, minHeight: 34 },
  miniText: { fontFamily: fonts.semibold, fontSize: 12, color: "#FFFFFF" },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 3 },
});
