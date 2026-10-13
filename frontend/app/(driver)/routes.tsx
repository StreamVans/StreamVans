import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Card, EmptyState, Loader } from "@/src/components/ui";
import { RoundStageBadge } from "@/src/components/courier/ParcelBits";
import { driverRoutes } from "@/src/api/courier";
import { fmtDate } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Driver → Routes tab: parcel rounds assigned to this driver (today first). */
export default function DriverRoutes() {
  const [data, setData] = useState<{ today: string; routes: any[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { driverRoutes().then(setData).catch(() => setData({ today: "", routes: [] })); }, []);
  usePolling(load, 15000);

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Routes" variant="driver" /><Loader /></View>;

  const today = data.routes.filter((r) => r.deliveryDate === data.today);
  const other = data.routes.filter((r) => r.deliveryDate !== data.today);

  const RouteCard = ({ r }: { r: any }) => (
    <Pressable onPress={() => router.push(`/(driver)/route/${r.id}` as any)} testID={`driver-route-${r.id}`}>
      <Card style={{ marginBottom: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <View style={styles.area}><Text style={styles.areaText}>{(r.areaCode || "RT").slice(0, 4)}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{r.partnerRouteId || r.id}</Text>
            <Text style={styles.sub}>{fmtDate(r.deliveryDate)}{r.deliveryDate === data.today ? " (today)" : ""} · {r.partnerName || "StreamVans"}</Text>
            <Text style={styles.sub}>{r.parcelCount} parcels · {r.stopCount} stops{r.zoneName ? ` · ${r.zoneName}` : ""}</Text>
          </View>
          <View style={{ alignItems: "flex-end", gap: 6 }}>
            <RoundStageBadge stage={r.dispatchStage} />
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </View>
        </View>
      </Card>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Routes" subtitle="Parcel rounds allocated to you" variant="driver" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {data.routes.length === 0 ? (
          <EmptyState icon="map-outline" title="No routes assigned yet" subtitle="StreamVans allocates routes as parcels are sorted at the depot — you'll get a notification." />
        ) : (
          <>
            {today.length > 0 && <Text style={styles.section}>Today</Text>}
            {today.map((r) => <RouteCard key={r.id} r={r} />)}
            {other.length > 0 && <Text style={styles.section}>Upcoming & recent</Text>}
            {other.map((r) => <RouteCard key={r.id} r={r} />)}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.brandDark, alignItems: "center", justifyContent: "center" },
  areaText: { fontFamily: fonts.heading, fontSize: 14, color: "#FFFFFF" },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: spacing.sm, marginTop: spacing.xs },
});
