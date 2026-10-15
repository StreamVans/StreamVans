import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/src/components/ui";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Home-screen header: compact logo (left), action (right, usually the notification bell) and an optional greeting block. */
export function BrandHeader({ right, greeting, sub, testID }: { right?: React.ReactNode; greeting?: string; sub?: string; testID?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + spacing.sm }]} testID={testID}>
      <View style={styles.row}>
        <Logo size={26} textOnly />
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {greeting ? (
        <View style={styles.greet}>
          <Text style={styles.hi} numberOfLines={2} maxFontSizeMultiplier={1.4} accessibilityRole="header">{greeting}</Text>
          {sub ? <Text style={styles.sub} numberOfLines={2} maxFontSizeMultiplier={1.4}>{sub}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.bg, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44 },
  right: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  greet: { marginTop: spacing.sm },
  hi: { fontFamily: fonts.display, fontSize: 26, color: colors.brandDark, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, marginTop: 2 },
});
