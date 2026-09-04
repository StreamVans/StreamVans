import React from "react";
import { View } from "react-native";
import { ScreenHeader } from "@/src/components/Header";
import { NotificationsPanel } from "@/src/components/NotificationsPanel";
import { colors } from "@/src/theme/theme";

export default function DriverNotifications() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Notifications" subtitle="Jobs, messages & payouts" back variant="driver" />
      <NotificationsPanel />
    </View>
  );
}
