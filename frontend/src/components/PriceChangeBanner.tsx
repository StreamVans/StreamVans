import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Admin Overview banner: the website changed a price / time slot and nobody has acknowledged it yet. */
export function PriceChangeBanner({ count, changes }: { count: number; changes?: string[] }) {
  if (!count) return null;
  const first = changes?.[0];
  return (
    <Pressable onPress={() => router.push("/(admin)/alerts")} style={styles.wrap} testID="price-change-banner" accessibilityRole="button">
      <View style={styles.icon}><Ionicons name="pricetag" size={18} color={colors.warning} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>Website pricing changed</Text>
        <Text style={styles.sub} numberOfLines={2}>
          {count} unread alert{count === 1 ? "" : "s"}{first ? ` · ${first}` : ""}
        </Text>
      </View>
      <Text style={styles.cta}>Review</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.warning} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.warning, minHeight: 56 },
  icon: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  cta: { fontFamily: fonts.semibold, fontSize: 13, color: colors.warning },
});
