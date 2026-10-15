import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { getNotifications } from "@/src/api/client";
import { usePolling } from "@/src/hooks/use-polling";
import { colors, fonts } from "@/src/theme/theme";

/** Bell icon with unread badge — auto-refreshes every 15s while visible.
 *  Pass `count` to drive the badge from another source (e.g. admin alerts). */
export function NotificationBell({ href, light, count, label }: { href: string; light?: boolean; count?: number; label?: string }) {
  const [unread, setUnread] = useState(0);
  const external = typeof count === "number";

  usePolling(() => {
    if (external) return;
    getNotifications().then((d) => setUnread(d.unread || 0)).catch(() => {});
  }, 15000);

  const n = external ? count : unread;
  return (
    <Pressable
      onPress={() => router.push(href as any)}
      hitSlop={8}
      style={[styles.btn, light && styles.btnLight]}
      accessibilityRole="button"
      accessibilityLabel={`${label || "Notifications"}${n > 0 ? `, ${n} unread` : ""}`}
      testID="notification-bell"
    >
      <Ionicons name={n > 0 ? "notifications" : "notifications-outline"} size={22} color={light ? "#fff" : colors.brandDark} />
      {n > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText} maxFontSizeMultiplier={1.1}>{n > 99 ? "99+" : n}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  btnLight: { backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.2)" },
  badge: { position: "absolute", top: -5, right: -5, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: colors.bg },
  badgeText: { fontFamily: fonts.semibold, fontSize: 10, color: "#fff" },
});
