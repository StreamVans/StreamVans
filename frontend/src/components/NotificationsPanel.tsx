import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Card, EmptyState, Loader } from "@/src/components/ui";
import { getNotifications, markNotificationsRead } from "@/src/api/client";
import { timeAgo } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

const KIND_META: Record<string, { icon: string; color: string }> = {
  bid: { icon: "pricetag", color: colors.brand },
  chat: { icon: "chatbubble", color: colors.success },
  payment: { icon: "card", color: colors.success },
  won: { icon: "trophy", color: colors.accent },
  status: { icon: "navigate", color: colors.brand },
  payout: { icon: "cash", color: colors.success },
  account: { icon: "shield-checkmark", color: colors.brand },
  info: { icon: "information-circle", color: colors.textSecondary },
};

/** Notification centre list — marks everything read once loaded. */
export function NotificationsPanel() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    getNotifications()
      .then((d) => {
        setData(d);
        if (d.unread > 0) markNotificationsRead().catch(() => {});
      })
      .catch(() => setData({ items: [], unread: 0 }));
  }, []);

  if (!data) return <Loader />;
  const items = data.items || [];

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
      {items.length === 0 && (
        <EmptyState icon="notifications-off-outline" title="No notifications yet" subtitle="Bids, messages, payments and status updates will appear here." />
      )}
      {items.map((n: any) => {
        const meta = KIND_META[n.kind] || KIND_META.info;
        return (
          <Card
            key={n.id}
            flat
            style={{ marginBottom: spacing.sm, opacity: n.read ? 0.82 : 1 }}
            onPress={n.url ? () => router.push(n.url) : undefined}
            testID={`notification-${n.id}`}
          >
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={[styles.icon, { backgroundColor: `${meta.color}18` }]}>
                <Ionicons name={meta.icon as any} size={18} color={meta.color} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Text style={styles.title} numberOfLines={1}>{n.title}</Text>
                  {!n.read && <View style={styles.dot} />}
                </View>
                <Text style={styles.body} numberOfLines={2}>{n.body}</Text>
                <Text style={styles.time}>{timeAgo(n.createdAt)}</Text>
              </View>
            </View>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 14, color: colors.text, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2, lineHeight: 18 },
  time: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted, marginTop: 4 },
});
