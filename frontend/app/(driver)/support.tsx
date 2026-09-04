import React from "react";
import { View } from "react-native";
import { ScreenHeader } from "@/src/components/Header";
import { SupportContent } from "@/src/components/SupportContent";
import { colors } from "@/src/theme/theme";

export default function DriverSupport() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Help & Support" subtitle="FAQs and contact" back variant="driver" />
      <SupportContent />
    </View>
  );
}
