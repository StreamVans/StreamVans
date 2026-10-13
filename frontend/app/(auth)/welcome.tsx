import React from "react";
import { ImageBackground, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Logo } from "@/src/components/ui";
import { COMPANY, HERO_IMAGE } from "@/src/constants/company";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const ROLES = [
  { key: "customer", label: "I'm a Customer", desc: "Book a van, get quotes & post jobs", icon: "person", color: colors.brand, route: "/(auth)/customer-auth" },
  { key: "driver", label: "I'm a Driver", desc: "Find jobs, bid & get paid", icon: "car", color: colors.accent, route: "/(auth)/driver-auth" },
  { key: "staff", label: "Staff / Admin", desc: "Manage jobs, drivers & payouts", icon: "shield-checkmark", color: colors.brandDark, route: "/(auth)/staff-login" },
] as const;

export default function Welcome() {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ImageBackground source={{ uri: HERO_IMAGE }} style={styles.hero}>
        <LinearGradient colors={["rgba(10,37,64,0.55)", "rgba(10,37,64,0.95)"]} style={StyleSheet.absoluteFill} />
        <View style={[styles.heroInner, { paddingTop: insets.top + spacing.xl }]}>
          <Logo size={30} light />
          <Text style={styles.tagline}>{COMPANY.tagline}</Text>
          <Text style={styles.sub}>{COMPANY.description}</Text>
        </View>
      </ImageBackground>

      <View style={styles.body}>
        <Text style={styles.choose}>Choose how you&rsquo;d like to continue</Text>
        {ROLES.map((r) => (
          <Pressable
            key={r.key}
            testID={`role-${r.key}`}
            onPress={() => router.push(r.route as any)}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.92, transform: [{ scale: 0.995 }] }]}
          >
            <View style={[styles.cardIcon, { backgroundColor: r.color }]}>
              <Ionicons name={r.icon as any} size={24} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardLabel}>{r.label}</Text>
              <Text style={styles.cardDesc}>{r.desc}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </Pressable>
        ))}
        <Text style={styles.footer}>{COMPANY.name} · Co. No. {COMPANY.companyNo}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 300 },
  heroInner: { flex: 1, paddingHorizontal: spacing.xl, justifyContent: "flex-end", paddingBottom: spacing.xl, gap: spacing.sm },
  tagline: { fontFamily: fonts.display, fontSize: 26, color: "#fff", marginTop: spacing.md, lineHeight: 32 },
  sub: { fontFamily: fonts.regular, fontSize: 14, color: "rgba(255,255,255,0.85)", lineHeight: 20 },
  body: { flex: 1, padding: spacing.lg, gap: spacing.md },
  choose: { fontFamily: fonts.heading, fontSize: fontSize.lg, color: colors.text, marginTop: spacing.sm, marginBottom: spacing.xs },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, borderWidth: 1, borderColor: colors.border },
  cardIcon: { width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  cardLabel: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  cardDesc: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  footer: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.lg },
});
