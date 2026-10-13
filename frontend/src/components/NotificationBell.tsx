import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { getNotifications } from "@/src/api/client";
import { usePolling } from "@/src/hooks/use-polling";
import { colors, fonts } from "@/src/theme/theme";

/** Bell icon with unread badge — auto-refreshes every 15s while visible. */
export function NotificationBell({ href, light }: { href: string; light?: boolean }) {
  const [unread, setUnread] = useState(0);

  usePolling(() => {
    getNotifications().then((d) => setUnread(d.unread || 0)).catch(() => {});
  }, 15000);

  return (
    <Pressable onPress={() => router.push(href as any)} hitSlop={8} style={[styles.btn, light && styles.btnLight]} testID="notification-bell">
      <Ionicons name={unread > 0 ? "notifications" : "notifications-outline"} size={20} color={light ? "#fff" : colors.text} />
      {unread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unread > 9 ? "9+" : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  btnLight: { backgroundColor: "rgba(255,255,255,0.14)", borderColor: "rgba(255,255,255,0.2)" },
  badge: { position: "absolute", top: -4, right: -4, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: colors.error, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { fontFamily: fonts.semibold, fontSize: 10, color: "#fff" },
});
