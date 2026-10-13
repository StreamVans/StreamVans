import React from "react";
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Card, Logo, SectionTitle } from "@/src/components/ui";
import { ContactRow } from "@/src/components/WhatsAppBar";
import { NotificationBell } from "@/src/components/NotificationBell";
import { useAuth } from "@/src/context/AuthContext";
import { COMPANY, HERO_IMAGE, HOW_IT_WORKS_CUSTOMER, TRUST_BADGES } from "@/src/constants/company";
import { useSiteContent } from "@/src/hooks/use-site-content";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function CustomerHome() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const firstName = (profile?.name || "there").split(" ")[0];
  const { services: SERVICES } = useSiteContent(); // live copy from streamvans.com

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
      <ImageBackground source={{ uri: HERO_IMAGE }} style={styles.hero}>
        <LinearGradient colors={["rgba(14,46,82,0.45)", "rgba(14,46,82,0.92)"]} style={StyleSheet.absoluteFill} />
        <View style={[styles.bell, { top: insets.top + spacing.sm }]}>
          <NotificationBell href="/(customer)/notifications" light />
        </View>
        <View style={[styles.heroInner, { paddingTop: insets.top + spacing.md }]}>
          <Logo size={24} light />
          <Text style={styles.hi}>Hi {firstName} 👋</Text>
          <Text style={styles.tagline}>{COMPANY.tagline}</Text>
        </View>
      </ImageBackground>

      <View style={styles.actions}>
        <Pressable style={[styles.cta, { backgroundColor: colors.brand }]} onPress={() => router.push("/(customer)/book")} testID="cta-book">
          <View style={styles.ctaIcon}><Ionicons name="calendar" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>Book Now</Text>
            <Text style={styles.ctaSub}>Secure your booking in minutes</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
        </Pressable>
        <Pressable style={[styles.cta, { backgroundColor: colors.success }]} onPress={() => router.push("/(customer)/book")} testID="cta-quotes">
          <View style={styles.ctaIcon}><Ionicons name="flash" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>Get Instant Quotes</Text>
            <Text style={styles.ctaSub}>Compare prices from verified providers</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
        </Pressable>
        <Pressable style={[styles.cta, { backgroundColor: colors.brandBright }]} onPress={() => router.push("/(customer)/marketplace")} testID="cta-post">
          <View style={styles.ctaIcon}><Ionicons name="megaphone" size={20} color="#fff" /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.ctaTitle}>Post a Job</Text>
            <Text style={styles.ctaSub}>Get detailed quotes from drivers</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="rgba(255,255,255,0.8)" />
        </Pressable>
      </View>

      <View style={styles.section}>
        <SectionTitle title="Our services" />
        {SERVICES.map((s) => (
          <Card key={s.key} flat style={{ marginBottom: spacing.sm }} testID={`service-${s.key}`}>
            <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
              <View style={styles.servIcon}><Ionicons name={s.icon as any} size={22} color={colors.brand} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.servTitle}>{s.title}</Text>
                <Text style={styles.servTag} numberOfLines={2}>{s.tagline}</Text>
              </View>
              {s.price ? <Text style={styles.servPrice}>{s.price}</Text> : null}
            </View>
          </Card>
        ))}
      </View>

      <View style={styles.section}>
        <SectionTitle title="How it works" />
        <Card>
          {HOW_IT_WORKS_CUSTOMER.map((step, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepNum}><Text style={styles.stepNumText}>{i + 1}</Text></View>
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </Card>
      </View>

      <View style={styles.section}>
        <SectionTitle title="Why StreamVans" />
        <View style={styles.badges}>
          {TRUST_BADGES.map((b) => (
            <View key={b.label} style={styles.badge}>
              <Ionicons name={b.icon as any} size={16} color={colors.success} />
              <Text style={styles.badgeText}>{b.label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <SectionTitle title="Need help now?" />
        <ContactRow />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: { height: 250 },
  heroInner: { flex: 1, paddingHorizontal: spacing.lg, justifyContent: "flex-end", paddingBottom: 52, gap: 4 },
  hi: { fontFamily: fonts.display, fontSize: 24, color: "#fff", marginTop: spacing.sm },
  tagline: { fontFamily: fonts.regular, fontSize: 13, color: "rgba(255,255,255,0.85)" },
  actions: { gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: -32 },
  bell: { position: "absolute", right: spacing.lg, zIndex: 2 },
  cta: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 64 },
  ctaIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  ctaTitle: { fontFamily: fonts.heading, fontSize: 16, color: "#fff" },
  ctaSub: { fontFamily: fonts.regular, fontSize: 12, color: "rgba(255,255,255,0.85)", marginTop: 1 },
  section: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  servIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  servTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  servTag: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  servPrice: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  step: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  stepText: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  badgeText: { fontFamily: fonts.medium, fontSize: 12, color: colors.text },
});
