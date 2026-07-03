import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { adminListBookings, adminUpdateBookingStatus } from "@/src/api/client";
import { bookingStatusMeta, gbp, paymentMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function AdminBookings() {
  const toast = useToast();
  const [items, setItems] = useState<any[] | null>(null);
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { adminListBookings().then(setItems).catch(() => setItems([])); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setStatus = async (id: string, status: string) => {
    setBusy(id);
    try { await adminUpdateBookingStatus(id, status); toast.show(`Booking ${status}`, "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  if (items === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Bookings" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Bookings" subtitle={`${items.length} total`} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {items.length === 0 ? (
          <EmptyState icon="calendar-outline" title="No bookings" subtitle="Direct vehicle/removal bookings appear here." />
        ) : (
          items.map((b) => {
            const sm = bookingStatusMeta(b.status);
            const pm = paymentMeta(b.paymentStatus);
            return (
              <Card key={b.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{b.package || b.category}</Text>
                    <Text style={styles.meta}>{b.customerName} · {b.date} {b.slot ? `· ${String(b.slot).split(" ")[0]}` : ""}</Text>
                  </View>
                  <Text style={styles.amt}>{gbp(b.total)}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6, marginTop: spacing.sm, flexWrap: "wrap" }}>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                  <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                  {b.status !== "Confirmed" && <Button small title="Confirm" icon="checkmark" variant="success" onPress={() => setStatus(b.id, "Confirmed")} loading={busy === b.id} />}
                  {b.status !== "Cancelled" && <Button small title="Cancel" icon="close" variant="outline" onPress={() => setStatus(b.id, "Cancelled")} loading={busy === b.id} />}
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
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  amt: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
});
