import React, { useCallback, useState } from "react";
import { Redirect, Tabs } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useAuth } from "@/src/context/AuthContext";
import { usePolling } from "@/src/hooks/use-polling";
import { adminAlerts } from "@/src/api/client";
import { colors, fonts } from "@/src/theme/theme";

export default function AdminLayout() {
  const { session, loading } = useAuth();
  const [alertCount, setAlertCount] = useState(0);
  const loadAlerts = useCallback(() => {
    if (!session || session.role !== "staff") return;
    adminAlerts().then((a) => setAlertCount(a.total || 0)).catch(() => {});
  }, [session]);
  usePolling(loadAlerts, 30000);

  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/welcome" />;
  if (session.role !== "staff") return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brandDark,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 62, paddingBottom: 8, paddingTop: 6 },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 10 },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarAllowFontScaling: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Overview", tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart" size={size} color={color} /> }} />
      <Tabs.Screen name="jobs" options={{ title: "Jobs", tabBarIcon: ({ color, size }) => <Ionicons name="briefcase" size={size} color={color} /> }} />
      <Tabs.Screen name="parcels" options={{ title: "Parcels", tabBarIcon: ({ color, size }) => <Ionicons name="cube" size={size} color={color} /> }} />
      <Tabs.Screen name="routes" options={{ title: "Routes", tabBarIcon: ({ color, size }) => <Ionicons name="git-network" size={size} color={color} /> }} />
      <Tabs.Screen name="drivers" options={{ title: "Drivers", tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color} /> }} />
      <Tabs.Screen
        name="alerts"
        options={{
          title: "Alerts",
          tabBarBadge: alertCount > 0 ? (alertCount > 99 ? "99+" : alertCount) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.error, color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 10 },
          tabBarIcon: ({ color, size }) => <Ionicons name="notifications" size={size} color={color} />,
        }}
      />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal-circle" size={size} color={color} /> }} />
      <Tabs.Screen name="bookings" options={{ href: null }} />
      <Tabs.Screen name="finance" options={{ href: null }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
      <Tabs.Screen name="courier/batch/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/round/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/parcel/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/settings" options={{ href: null }} />
    </Tabs>
  );
}
