import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Card, Chip, ChipRow, EmptyState, Loader, Stars } from "@/src/components/ui";
import { adminListDrivers } from "@/src/api/client";
import { driverStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Filter = "all" | "review" | "pending" | "verified" | "other";

/** Admin → Drivers: verification queue first. All decisions (per-document review, verify, reject, suspend) happen on the driver detail screen. */
export default function AdminDrivers() {
  const [drivers, setDrivers] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { adminListDrivers().then(setDrivers).catch(() => setDrivers((d) => d ?? [])); }, []);
  usePolling(load, 20000);

  if (drivers === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Drivers" /><Loader /></View>;

  const match = (d: any, f: Filter) =>
    f === "all" ? true : f === "review" ? d.docReview === "awaiting" : f === "pending" ? d.status === "pending" : f === "verified" ? d.status === "verified" : !["pending", "verified"].includes(d.status);
  const counts: Record<Filter, number> = { all: drivers.length, review: 0, pending: 0, verified: 0, other: 0 };
  (["review", "pending", "verified", "other"] as Filter[]).forEach((f) => { counts[f] = drivers.filter((d) => match(d, f)).length; });
  const list = drivers.filter((d) => match(d, filter)).sort((a, b) => Number(b.docReview === "awaiting") - Number(a.docReview === "awaiting"));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Drivers" subtitle={`${drivers.length} registered · ${counts.review} awaiting document review`} />
      <View style={{ paddingBottom: spacing.sm }}>
        <ChipRow>
          {([["all", "All"], ["review", "Docs to review"], ["pending", "Pending"], ["verified", "Verified"], ["other", "Rejected / suspended"]] as [Filter, string][]).map(([k, label]) => (
            <Chip key={k} label={`${label} (${counts[k]})`} active={filter === k} onPress={() => setFilter(k)} testID={`drivers-filter-${k}`} />
          ))}
        </ChipRow>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {list.length === 0 ? (
          <EmptyState icon="people-outline" title="No drivers here" subtitle={filter === "all" ? "Drivers who register will appear here for verification." : "Nothing matches this filter."} />
        ) : (
          list.map((d) => {
            const sm = driverStatusMeta(d.status);
            const v = d.verification || {};
            return (
              <Card key={d.id} style={{ marginBottom: spacing.md }} onPress={() => router.push(`/(admin)/driver/${d.id}` as any)} testID={`driver-${d.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.name} numberOfLines={1}>{d.name} {d.featured ? "⭐" : ""}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{d.vehicleType || "—"}{d.vehicleReg ? ` · ${d.vehicleReg}` : ""}{d.coverageArea ? ` · ${d.coverageArea}` : ""}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <Stars rating={d.rating || 0} />
                      <Text style={styles.meta}>{d.rating || 0} ({d.reviewCount || 0}) · {d.completedJobs || 0} jobs</Text>
                    </View>
                  </View>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                </View>
                <View style={styles.docsRow}>
                  <Ionicons name={v.allApproved ? "checkmark-circle" : "document-attach"} size={14} color={v.allApproved ? colors.success : colors.textMuted} />
                  <Text style={styles.docsText}>{v.approved ?? 0}/{v.requiredTotal ?? 7} documents approved</Text>
                  {d.docReview === "awaiting" ? <Badge label={`${v.awaitingReview?.length || 0} to review`} color={colors.warning} bg={colors.warningTint} icon="time" /> : null}
                  {!v.badgeConsistent ? <Badge label="Badge check" color={colors.error} bg={colors.errorTint} icon="alert-circle" /> : null}
                  {d.demo ? <Badge label="Demo" color={colors.textMuted} bg={colors.surfaceSubtle} icon="flask" /> : null}
                  <View style={{ flex: 1 }} />
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  docsRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider, flexWrap: "wrap" },
  docsText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
});
