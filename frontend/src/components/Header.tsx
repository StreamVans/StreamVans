import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { LinearGradient } from "expo-linear-gradient";
import { colors, fonts, fontSize, gradients, spacing } from "@/src/theme/theme";

type Props = {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  variant?: "navy" | "light" | "driver";
  testID?: string;
};

export function ScreenHeader({ title, subtitle, back, onBack, right, variant = "navy", testID }: Props) {
  const insets = useSafeAreaInsets();
  const light = variant === "light";
  const fg = light ? colors.text : "#fff";
  const sub = light ? colors.textSecondary : "rgba(255,255,255,0.78)";

  const inner = (
    <View style={[styles.row, { paddingTop: insets.top + spacing.sm }]} testID={testID}>
      {back && (
        <Pressable onPress={onBack || (() => router.back())} hitSlop={10} style={styles.backBtn} testID="header-back">
          <Ionicons name="chevron-back" size={22} color={fg} />
        </Pressable>
      )}
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, { color: fg }]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: sub }]} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );

  if (light) {
    return <View style={[styles.lightWrap, { paddingBottom: spacing.md }]}>{inner}</View>;
  }
  return (
    <LinearGradient colors={variant === "driver" ? gradients.driver : gradients.navy} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.gradient}>
      {inner}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { paddingBottom: spacing.lg, paddingHorizontal: spacing.lg, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  lightWrap: { backgroundColor: colors.surface, paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  backBtn: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.12)" },
  title: { fontFamily: fonts.heading, fontSize: fontSize.xl, letterSpacing: -0.3 },
  subtitle: { fontFamily: fonts.medium, fontSize: 13, marginTop: 2 },
  right: { marginLeft: spacing.sm },
});
