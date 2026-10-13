import React, { useCallback, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Card, EmptyState, ListRow, Loader, SectionTitle } from "@/src/components/ui";
import { NotificationBell } from "@/src/components/NotificationBell";
import { myOrders } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { jobStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

const CHATTABLE = ["accepted", "paid", "en_route", "loading", "delivered", "completed"];

/** Customer → Messages: one place for driver chats (per booked job) and support channels. */
export default function CustomerMessages() {
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { myOrders().then((d) => setJobs(d.jobs || [])).catch(() => setJobs([])); }, []);
  usePolling(load, 20000);

  const chats = (jobs || []).filter((j) => CHATTABLE.includes(j.status) || j.paymentStatus === "paid");
  const active = chats.filter((j) => j.status !== "completed");
  const past = chats.filter((j) => j.status === "completed");

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Messages" subtitle="Driver chats & support" right={<NotificationBell href="/(customer)/notifications" light />} />
      {jobs === null ? <Loader /> : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
        >
          <SectionTitle title="Driver chats" />
          {chats.length === 0 ? (
            <EmptyState icon="chatbubbles-outline" title="No driver chats yet" subtitle="Once you accept a driver's bid, you can message them here without sharing phone numbers." action="My bookings" onAction={() => router.push("/(customer)/orders")} />
          ) : (
            <Card style={{ marginBottom: spacing.md }}>
              {[...active, ...past].map((j) => {
                const m = jobStatusMeta(j.status);
                return (
                  <ListRow
                    key={j.id}
                    icon="chatbubble-ellipses"
                    iconColor={j.status === "completed" ? colors.textSecondary : colors.brand}
                    iconBg={j.status === "completed" ? colors.surfaceSubtle : colors.brandTint}
                    title={j.jobType}
                    subtitle={`${j.pickupArea || ""} → ${j.deliveryArea || ""} · ${m.label}`}
                    onPress={() => router.push(`/(customer)/chat/${j.id}?token=${j.token}` as any)}
                    testID={`chat-${j.id}`}
                  />
                );
              })}
            </Card>
          )}

          <SectionTitle title="StreamVans support" />
          <Card>
            <ListRow icon="help-buoy" title="Booking enquiries & complaints" subtitle="Help centre, FAQs and how to reach us" onPress={() => router.push("/(customer)/support")} testID="msg-support" />
            <ListRow icon="logo-whatsapp" iconColor={colors.success} iconBg={colors.successTint} title="WhatsApp us" subtitle={COMPANY.whatsappDisplay} onPress={() => Linking.openURL(`https://wa.me/${COMPANY.whatsapp}`)} testID="msg-whatsapp" />
            <ListRow icon="call" title="Call the office" subtitle={`${COMPANY.phoneDisplay} · Mon–Sat`} onPress={() => Linking.openURL(`tel:${COMPANY.phoneDial}`)} testID="msg-call" />
            <ListRow icon="mail" title="Email" subtitle={COMPANY.email} onPress={() => Linking.openURL(`mailto:${COMPANY.email}`)} testID="msg-email" />
          </Card>
          <Text style={styles.note}>Delivery updates for parcels arrive by notification and in Track Delivery.</Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.lg },
});
