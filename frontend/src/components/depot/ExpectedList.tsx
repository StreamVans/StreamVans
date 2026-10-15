import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Card } from "@/src/components/ui";
import { fmtDate } from "@/src/utils/courier";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Expected today: per partner manifest, how many parcels have arrived and how many are still to come. */
export function ExpectedList({ data }: { data: any | null }) {
  const m: any[] = data?.manifests || [];
  const t = data?.totals || { expected: 0, received: 0, remaining: 0 };
  return (
    <Card testID="expected-list">
      <View style={styles.head}>
        <Text style={styles.section}>Expected today</Text>
        {data ? <Text style={styles.meta} testID="expected-totals">{t.received} of {t.expected} received{t.remaining ? ` · ${t.remaining} to come` : t.expected ? " · all in ✓" : ""}</Text> : null}
      </View>
      {!data ? <Text style={styles.empty}>Loading manifests…</Text>
        : m.length === 0 ? <Text style={styles.empty}>No partner manifests expected at your depot today.</Text>
          : m.map((x, i) => {
            const pct = x.expected ? Math.round((100 * x.received) / x.expected) : 0;
            return (
              <View key={x.batchId} style={[styles.row, i === m.length - 1 && { borderBottomWidth: 0 }]} testID={`expected-${x.batchId}`}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
                    <Text style={styles.ref} numberOfLines={1}>{x.reference}</Text>
                    {x.complete ? <Badge label="Complete" color={colors.success} bg={colors.successTint} icon="checkmark-done" /> : x.overdue ? <Badge label={`Overdue · ${fmtDate(x.deliveryDate)}`} color={colors.error} bg={colors.errorTint} icon="time" /> : null}
                  </View>
                  <Text style={styles.partner} numberOfLines={1}>{x.partnerName}{x.awaitingSort ? ` · ${x.awaitingSort} awaiting sort` : ""}</Text>
                  <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }, x.complete && { backgroundColor: colors.success }]} /></View>
                </View>
                <View style={styles.counts}>
                  <Text style={styles.big}>{x.received}<Text style={styles.of}>/{x.expected}</Text></Text>
                  {x.remaining ? <Text style={styles.togo} testID={`expected-${x.batchId}-remaining`}>{x.remaining} to go</Text> : <Ionicons name="checkmark-circle" size={18} color={colors.success} />}
                </View>
              </View>
            );
          })}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs, gap: spacing.sm },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, flexShrink: 1, textAlign: "right" },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, paddingVertical: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 60 },
  ref: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, letterSpacing: 0.3 },
  partner: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceSubtle, overflow: "hidden", marginTop: 6 },
  fill: { height: 6, backgroundColor: colors.brand },
  counts: { alignItems: "flex-end", minWidth: 64 },
  big: { fontFamily: fonts.display, fontSize: 20, color: colors.brandDark },
  of: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  togo: { fontFamily: fonts.semibold, fontSize: 11, color: colors.warning, marginTop: 2 },
});
