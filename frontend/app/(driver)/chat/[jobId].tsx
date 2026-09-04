import React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { JobChat } from "@/src/components/JobChat";
import { colors } from "@/src/theme/theme";

export default function DriverChat() {
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Chat with customer" subtitle={jobId} back variant="driver" />
      <JobChat jobId={jobId!} accent={colors.accent} />
    </View>
  );
}
