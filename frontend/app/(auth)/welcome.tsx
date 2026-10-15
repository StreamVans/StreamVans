import React from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const SERVICES = [
  { key: "removals", label: "Removals", icon: "home-outline" },
  { key: "single_item", label: "Single-item delivery", icon: "cube-outline" },
  { key: "business", label: "Business deliveries", icon: "storefront-outline" },
];

/** First-launch welcome. Designed to fit ONE screen: every block has a fixed, compact height and the
 *  van illustration takes whatever is left. On very short phones (or large system fonts) the page
 *  scrolls instead of clipping, so Help / About are always reachable. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const compact = height < 760; // e.g. iPhone SE / small Android
  const gap = compact ? spacing.sm : spacing.md;
  const heroMax = compact ? 170 : 260;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[styles.page, { gap, paddingTop: insets.top + spacing.xs, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}
      bounces={false}
      showsVerticalScrollIndicator={false}
      testID="welcome-screen"
    >
      <View style={styles.top}>
        <Text style={styles.wordmark} maxFontSizeMultiplier={1.1} accessibilityRole="header" accessibilityLabel="StreamVans">
          <Text style={{ color: colors.brand }}>Stream</Text>
          <Text style={{ color: colors.brandDark }}>Vans</Text>
        </Text>
        <Pressable onPress={() => router.push("/(auth)/customer-auth")} hitSlop={10} style={styles.signinBtn} accessibilityRole="button" accessibilityLabel="Sign in" testID="welcome-signin">
          <Text style={styles.signin} maxFontSizeMultiplier={1.1}>Sign in</Text>
        </Pressable>
      </View>

      <View>
        <Text style={[styles.headline, compact && styles.headlineCompact]} maxFontSizeMultiplier={1.1}>Moving and deliveries,{"\n"}made simple.</Text>
        <Text style={styles.sub} maxFontSizeMultiplier={1.1}>Get a quote and manage your booking in one place.</Text>
      </View>

      <View style={styles.heroWrap}>
        <Image source={require("@/assets/images/welcome-van.png")} style={[styles.hero, { maxHeight: heroMax }]} resizeMode="contain" accessibilityIgnoresInvertColors accessible accessibilityLabel="StreamVans van being loaded with boxes" />
      </View>

      <View style={{ gap: compact ? 6 : spacing.sm }}>
        {SERVICES.map((s) => (
          <View key={s.key} style={styles.service} testID={`welcome-service-${s.key}`}>
            <View style={styles.serviceIcon}><Ionicons name={s.icon as any} size={20} color={colors.brand} /></View>
            <Text style={styles.serviceLabel} maxFontSizeMultiplier={1.1}>{s.label}</Text>
          </View>
        ))}
      </View>

      <Pressable onPress={() => router.push("/(auth)/customer-auth?next=quote")} style={({ pressed }) => [styles.cta, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Get a quote" testID="welcome-quote">
        <View style={{ width: 18 }} />
        <Text style={styles.ctaText} maxFontSizeMultiplier={1.1}>Get a quote</Text>
        <Ionicons name="arrow-forward" size={18} color={colors.onBrand} />
      </Pressable>

      <Pressable onPress={() => router.push("/(auth)/driver-auth")} style={({ pressed }) => [styles.driverCard, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityLabel="Drive with StreamVans. Access jobs or apply to join" testID="welcome-driver">
        <Ionicons name="person" size={26} color={colors.accent} />
        <View style={{ flex: 1 }}>
          <Text style={styles.driverTitle} maxFontSizeMultiplier={1.1}>Drive with StreamVans</Text>
          <Text style={styles.driverSub} maxFontSizeMultiplier={1.1}>Access jobs or apply to join</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </Pressable>

      <View style={styles.links}>
        <Pressable onPress={() => router.push("/help" as any)} hitSlop={10} style={styles.linkBtn} accessibilityRole="link" testID="welcome-help"><Text style={styles.link} maxFontSizeMultiplier={1.1}>Help</Text></Pressable>
        <View style={styles.dot} />
        <Pressable onPress={() => router.push("/about" as any)} hitSlop={10} style={styles.linkBtn} accessibilityRole="link" testID="welcome-about"><Text style={styles.link} maxFontSizeMultiplier={1.1}>About StreamVans</Text></Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: spacing.lg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 40 },
  wordmark: { fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.5 },
  signinBtn: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.xs },
  signin: { fontFamily: fonts.medium, fontSize: 15, color: colors.brand },
  headline: { fontFamily: fonts.display, fontSize: 24, lineHeight: 29, color: colors.brandDark, letterSpacing: -0.5 },
  headlineCompact: { fontSize: 21, lineHeight: 25 },
  sub: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.textSecondary, marginTop: 4 },
  heroWrap: { flex: 1, minHeight: 110, alignItems: "center", justifyContent: "center" },
  hero: { width: "100%", height: "100%" },
  service: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 40 },
  serviceIcon: { width: 40, height: 40, borderRadius: 11, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  serviceLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, flex: 1 },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.brand, borderRadius: radius.md, minHeight: 48, paddingHorizontal: spacing.lg },
  ctaText: { fontFamily: fonts.semibold, fontSize: 15, color: colors.onBrand },
  driverCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.border, minHeight: 56 },
  driverTitle: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  driverSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  links: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border },
  linkBtn: { minHeight: 40, justifyContent: "center", paddingHorizontal: spacing.xs },
  link: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary },
  dot: { width: 1, height: 14, backgroundColor: colors.border },
});
