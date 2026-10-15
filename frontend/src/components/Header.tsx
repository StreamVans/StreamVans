import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Props = {
  title: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
  /** Kept for call-site compatibility — every header is now the compact light style (navy title on the page background). */
  variant?: "navy" | "light" | "driver";
  testID?: string;
};

/** Compact screen header: sits below the status bar / notch, navy heading, optional back + right action. */
export function ScreenHeader({ title, subtitle, back, onBack, right, testID }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + spacing.sm }]} testID={testID}>
      <View style={styles.row}>
        {back ? (
          <Pressable onPress={onBack || (() => router.back())} hitSlop={10} style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Go back" testID="header-back">
            <Ionicons name="chevron-back" size={22} color={colors.brandDark} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={2} maxFontSizeMultiplier={1.4} accessibilityRole="header">{title}</Text>
          {subtitle ? <Text style={styles.subtitle} numberOfLines={2} maxFontSizeMultiplier={1.4}>{subtitle}</Text> : null}
        </View>
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 },
  backBtn: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  title: { fontFamily: fonts.display, fontSize: 22, color: colors.brandDark, letterSpacing: -0.3 },
  subtitle: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  right: { marginLeft: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.sm },
});
