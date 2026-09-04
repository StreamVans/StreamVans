import React from "react";
import { View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { JobChat } from "@/src/components/JobChat";
import { colors } from "@/src/theme/theme";

export default function CustomerChat() {
  const { jobId, token } = useLocalSearchParams<{ jobId: string; token: string }>();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Chat with your driver" subtitle={jobId} back />
      <JobChat jobId={jobId!} token={token} />
    </View>
  );
}
