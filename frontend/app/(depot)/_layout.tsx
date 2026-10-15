import React from "react";
import { Redirect, Tabs } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/src/context/AuthContext";
import { tabBarOptions } from "@/src/theme/tabs";
import { colors } from "@/src/theme/theme";

/** Parcel Receiving Staff — three tabs only: Scan · Received Today · Account. */
export default function DepotLayout() {
  const { session, loading } = useAuth();
  const insets = useSafeAreaInsets();
  if (loading) return null;
  if (!session) return <Redirect href="/(auth)/welcome" />;
  if (session.role !== "depot") return <Redirect href="/" />;

  return (
    <Tabs screenOptions={tabBarOptions(insets, colors.brand)}>
      <Tabs.Screen name="index" options={{ title: "Scan", tabBarIcon: ({ color, size }) => <Ionicons name="barcode" size={size} color={color} /> }} />
      <Tabs.Screen name="received" options={{ title: "Received Today", tabBarIcon: ({ color, size }) => <Ionicons name="checkmark-done" size={size} color={color} /> }} />
      <Tabs.Screen name="account" options={{ title: "Account", tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} /> }} />
    </Tabs>
  );
}
