import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { BrandHeader } from "@/src/components/BrandHeader";
import { Badge, Card, SectionTitle } from "@/src/components/ui";
import { NotificationBell } from "@/src/components/NotificationBell";
import { useAuth } from "@/src/context/AuthContext";
import { usePolling } from "@/src/hooks/use-polling";
import { getConfig, myOrders } from "@/src/api/client";
import { bookingStatusMeta, formatDateShort, jobStatusMeta } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const SERVICE_ICON: Record<string, string> = { removals: "home-outline", single_item: "cube-outline", business: "business-outline" };
// Short tile labels so nothing clips in the three-up row (full names live on the Book screen).
const SERVICE_SHORT: Record<string, string> = { removals: "Removals", single_item: "Single-item delivery", business: "Business deliveries" };
const ACTIVE_JOB = ["accepted", "paid", "en_route", "loading", "delivered"];

/** Pick the booking/job the customer most needs to see: the soonest upcoming confirmed one, else the latest open one. */
function nextBooking(data: any) {
  const today = new Date().toISOString().slice(0, 10);
  const items: any[] = [
    ...(data?.bookings || []).filter((b: any) => b.status !== "Cancelled").map((b: any) => ({ ...b, sort: b.date || "9999" })),
    ...(data?.jobs || []).filter((j: any) => ACTIVE_JOB.includes(j.status) || j.status === "open").map((j: any) => ({ ...j, sort: j.date || "9999" })),
  ];
  const upcoming = items.filter((i) => i.sort >= today).sort((a, b) => a.sort.localeCompare(b.sort));
  return upcoming[0] || items.sort((a, b) => b.sort.localeCompare(a.sort))[0] || null;
}

export default function CustomerHome() {
  const { profile } = useAuth();
  const firstName = (profile?.name || "there").split(" ")[0];
  const [services, setServices] = useState<any[]>([]);
  const [orders, setOrders] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { getConfig().then((c) => setServices(c.services || [])).catch(() => {}); }, []);
  const load = useCallback(() => { myOrders().then(setOrders).catch(() => {}); }, []);
  usePolling(load, 20000);

  const next = nextBooking(orders);
  const nextMeta = next ? (next.kind === "job" ? jobStatusMeta(next.status) : bookingStatusMeta(next.status)) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BrandHeader greeting={`Hi ${firstName}`} sub="What do you need to move?" right={<NotificationBell href="/(customer)/notifications" />} testID="customer-home-header" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {/* Direct booking (StreamVans price) vs marketplace quotes (driver offers) — kept visibly separate. */}
        <Pressable style={({ pressed }) => [styles.primaryCta, pressed && { opacity: 0.9 }]} onPress={() => router.push("/(customer)/book")} accessibilityRole="button" testID="cta-book">
          <Ionicons name="bus" size={26} color={colors.onBrand} />
          <Text style={styles.primaryText} maxFontSizeMultiplier={1.2}>Book a StreamVans service</Text>
          <Ionicons name="chevron-forward" size={20} color={colors.onBrand} />
        </Pressable>
        <Pressable style={({ pressed }) => [styles.secondaryCta, pressed && { opacity: 0.9 }]} onPress={() => router.push("/(customer)/marketplace")} accessibilityRole="button" testID="cta-post">
          <Ionicons name="document-text-outline" size={26} color={colors.brandDark} />
          <View style={{ flex: 1 }}>
            <Text style={styles.secondaryTitle} maxFontSizeMultiplier={1.2}>Compare driver quotes</Text>
            <Text style={styles.secondarySub} maxFontSizeMultiplier={1.2}>Receive offers for your job</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </Pressable>

        {next && nextMeta ? (
          <View style={styles.section}>
            <SectionTitle title="Your next booking" />
            <Card testID="next-booking">
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={styles.nextIcon}><Ionicons name="car-outline" size={30} color={colors.brand} /></View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                    <Text style={styles.nextTitle} numberOfLines={1}>{next.kind === "job" ? next.jobType : (next.package || next.category)}</Text>
                    <Badge label={nextMeta.label} color={nextMeta.color} bg={nextMeta.bg} />
                  </View>
                  <View style={styles.nextRow}><Ionicons name="calendar-outline" size={15} color={colors.textSecondary} /><Text style={styles.nextMeta}>{next.date ? formatDateShort(next.date) : "Date to confirm"}{next.slot ? ` · ${String(next.slot).split(" ")[0]}` : ""}</Text></View>
                  <View style={styles.nextRow}><Ionicons name="location-outline" size={15} color={colors.textSecondary} /><Text style={styles.nextMeta} numberOfLines={1}>{next.kind === "job" ? `${next.pickupArea || "Pickup"} to ${next.deliveryArea || "drop-off"}` : `${next.pickup || "Pickup"}${next.dropoff ? ` to ${next.dropoff}` : ""}`}</Text></View>
                </View>
              </View>
              <Pressable onPress={() => router.push(next.kind === "job" ? `/(customer)/job/${next.id}?token=${next.token}` : `/(customer)/booking/${next.id}`)} style={styles.viewLink} hitSlop={8} accessibilityRole="link" testID="next-booking-view">
                <Text style={styles.viewText}>{next.kind === "job" ? "View job" : "View booking"}</Text>
                <Ionicons name="chevron-forward" size={16} color={colors.brand} />
              </Pressable>
            </Card>
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionTitle title="Our services" />
          <View style={styles.servRow}>
            {services.map((s) => (
              <Pressable key={s.key} style={({ pressed }) => [styles.servTile, pressed && { opacity: 0.9 }]} onPress={() => router.push(`/(customer)/book?service=${s.key}`)} accessibilityRole="button" accessibilityLabel={s.name} testID={`service-${s.key}`}>
                <View style={styles.servIcon}><Ionicons name={(SERVICE_ICON[s.key] || "cube-outline") as any} size={24} color={colors.brandDark} /></View>
                <Text style={styles.servTitle} numberOfLines={2} maxFontSizeMultiplier={1.2}>{SERVICE_SHORT[s.key] || s.name}</Text>
              </Pressable>
            ))}
          </View>
          {services.length === 0 && <Card flat><Text style={styles.servTag}>Loading services…</Text></Card>}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  primaryCta: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.brand, borderRadius: radius.md, paddingHorizontal: spacing.lg, minHeight: 64, marginBottom: spacing.sm },
  primaryText: { flex: 1, fontFamily: fonts.heading, fontSize: 16, color: colors.onBrand },
  secondaryCta: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.lg, minHeight: 64 },
  secondaryTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  secondarySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 1 },
  section: { marginTop: spacing.xl },
  nextIcon: { width: 60, height: 60, borderRadius: radius.md, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  nextTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, flexShrink: 1 },
  nextRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  nextMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, flexShrink: 1 },
  viewLink: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 2, marginTop: spacing.sm, minHeight: 32 },
  viewText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.brand },
  servRow: { flexDirection: "row", gap: spacing.sm },
  servTile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.md, alignItems: "center", justifyContent: "center", minHeight: 120 },
  servIcon: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.surfaceSubtle, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  servTitle: { fontFamily: fonts.heading, fontSize: 13, color: colors.text, textAlign: "center" },
  servTag: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, marginTop: 4, textAlign: "center", lineHeight: 15 },
});
