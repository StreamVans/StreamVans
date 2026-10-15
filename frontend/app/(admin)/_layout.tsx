import React from "react";
import { Redirect, Tabs } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { tabBarOptions } from "@/src/theme/tabs";
import { colors } from "@/src/theme/theme";

export default function AdminLayout() {
  const { session, loading } = useAuth();
  const insets = useSafeAreaInsets();
  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/welcome" />;
  if (session.role !== "staff") return <Redirect href="/" />;

  return (
    <Tabs screenOptions={tabBarOptions(insets, colors.brand)}>
      <Tabs.Screen name="index" options={{ title: "Overview", tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={color} /> }} />
      <Tabs.Screen name="jobs" options={{ title: "Jobs", tabBarIcon: ({ color, size }) => <Ionicons name="document-text" size={size} color={color} /> }} />
      <Tabs.Screen name="drivers" options={{ title: "Drivers", tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={color} /> }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal" size={size} color={color} /> }} />
      {/* Alerts sit behind the notification bell; parcels, routes, finance, bookings & settings live under More */}
      <Tabs.Screen name="alerts" options={{ href: null }} />
      <Tabs.Screen name="parcels" options={{ href: null }} />
      <Tabs.Screen name="routes" options={{ href: null }} />
      <Tabs.Screen name="bookings" options={{ href: null }} />
      <Tabs.Screen name="finance" options={{ href: null }} />
      <Tabs.Screen name="messages" options={{ href: null }} />
      <Tabs.Screen name="driver/[id]" options={{ href: null }} />
      <Tabs.Screen name="job/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/batch/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/round/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/parcel/[id]" options={{ href: null }} />
      <Tabs.Screen name="courier/settings" options={{ href: null }} />
      <Tabs.Screen name="depot-staff" options={{ href: null }} />
    </Tabs>
  );
}
