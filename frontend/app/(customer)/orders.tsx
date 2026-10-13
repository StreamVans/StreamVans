import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Card, EmptyState, Loader, SectionTitle } from "@/src/components/ui";
import { myOrders } from "@/src/api/client";
import { bookingStatusMeta, gbp, jobStatusMeta, paymentMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function Orders() {
  const [data, setData] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    myOrders().then(setData).catch(() => setData({ jobs: [], bookings: [] }));
  }, []);
  usePolling(load, 12000);

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="My Orders" /><Loader /></View>;

  const jobs = data.jobs || [];
  const bookings = data.bookings || [];
  const empty = jobs.length === 0 && bookings.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="My Orders" subtitle="Marketplace jobs & bookings" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {empty && <EmptyState icon="receipt-outline" title="Nothing here yet" subtitle="Book a service or post a marketplace job to get started." action="Book now" onAction={() => router.push("/(customer)/book")} />}

        {jobs.length > 0 && <SectionTitle title="Marketplace jobs" />}
        {jobs.map((j: any) => {
          const sm = jobStatusMeta(j.status);
          const pm = paymentMeta(j.paymentStatus);
          return (
            <Card key={j.id} flat style={{ marginBottom: spacing.sm }} onPress={() => router.push(`/(customer)/job/${j.id}?token=${j.token}`)} testID={`order-job-${j.id}`}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{j.jobType}</Text>
                  <Text style={styles.meta}>{j.pickupArea} → {j.deliveryArea} · {j.date || "flexible"}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
              <View style={styles.footer}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                  <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                </View>
                <Text style={styles.amt}>{j.acceptedAmount ? gbp(j.acceptedAmount) : (j.budget || `${j.bidCount || 0} bids`)}</Text>
              </View>
            </Card>
          );
        })}

        {bookings.length > 0 && <View style={{ height: spacing.md }} />}
        {bookings.length > 0 && <SectionTitle title="Bookings" />}
        {bookings.map((b: any) => {
          const sm = bookingStatusMeta(b.status);
          const pm = paymentMeta(b.paymentStatus);
          return (
            <Card key={b.id} flat style={{ marginBottom: spacing.sm }} onPress={() => router.push(`/(customer)/booking/${b.id}`)} testID={`order-booking-${b.id}`}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{b.package || b.category}</Text>
                  <Text style={styles.meta}>{b.category} · {b.date} {b.slot ? `· ${String(b.slot).split(" ")[0]}` : ""}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </View>
              <View style={styles.footer}>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                  <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                </View>
                <Text style={styles.amt}>{gbp(b.total)}</Text>
              </View>
            </Card>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  amt: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
});
