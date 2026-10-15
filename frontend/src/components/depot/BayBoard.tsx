import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Card } from "@/src/components/ui";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Live bay board: for each sorting bay (delivery area) how many parcels are waiting to be sorted vs already in the bay. */
export function BayBoard({ data, highlightBayId }: { data: any | null; highlightBayId?: string | null }) {
  return (
    <Card testID="bay-board">
      <View style={styles.head}>
        <Text style={styles.section}>Bays — live</Text>
        {data ? <Text style={styles.meta}>{data.sortedByMe} sorted by you today</Text> : null}
      </View>
      {!data ? <Text style={styles.empty}>Loading bays…</Text>
        : data.bays.length === 0 ? <Text style={styles.empty}>No delivery areas set up for this depot yet — ask your administrator to add bays in Courier settings.</Text>
          : (
            <>
              <Text style={styles.totals} testID="bay-totals">{data.awaitingTotal} awaiting sort · {data.sortedInDepot} in bays</Text>
              {data.bays.map((b: any, i: number) => {
                const total = b.awaiting + b.sorted;
                const pct = total ? Math.round((100 * b.sorted) / total) : 0;
                const hot = highlightBayId !== undefined && highlightBayId === b.id;
                return (
                  <View key={b.id || "none"} style={[styles.row, hot && styles.rowHot, i === data.bays.length - 1 && { borderBottomWidth: 0 }]} testID={`bay-${b.id || "none"}`}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                        <Text style={styles.name} numberOfLines={1}>{b.name}</Text>
                        {hot ? <Badge label="Just sorted" color={colors.success} bg={colors.successTint} icon="checkmark" /> : null}
                      </View>
                      {b.postcodes?.length ? <Text style={styles.pcs} numberOfLines={1}>{b.postcodes.join(" · ")}</Text> : null}
                      <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
                    </View>
                    <View style={styles.counts}>
                      <Text style={styles.big} testID={`bay-${b.id || "none"}-sorted`}>{b.sorted}</Text>
                      <Text style={styles.small}>in bay</Text>
                      {b.awaiting ? <Text style={styles.waiting}>{b.awaiting} to sort</Text> : <Ionicons name="checkmark-circle" size={16} color={colors.success} />}
                    </View>
                  </View>
                );
              })}
            </>
          )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, paddingVertical: spacing.sm, lineHeight: 18 },
  totals: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.xs },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 60 },
  rowHot: { backgroundColor: colors.successTint, marginHorizontal: -spacing.sm, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, flexShrink: 1 },
  pcs: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceSubtle, overflow: "hidden", marginTop: 6 },
  fill: { height: 6, backgroundColor: colors.success },
  counts: { alignItems: "flex-end", minWidth: 64 },
  big: { fontFamily: fonts.display, fontSize: 22, color: colors.brandDark },
  small: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: -2 },
  waiting: { fontFamily: fonts.semibold, fontSize: 11, color: colors.warning, marginTop: 2 },
});
