import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { Button, Logo } from "@/src/components/ui";
import { COMPANY, HERO_IMAGE, TRUST_BADGES } from "@/src/constants/company";
import { colors, fonts, fontSize, gradients, radius, spacing } from "@/src/theme/theme";

export default function Welcome() {
  const insets = useSafeAreaInsets();
  return (
    <LinearGradient colors={gradients.hero} style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl, paddingHorizontal: spacing.lg }}>
        <View style={styles.brandRow}>
          <Logo size={26} light />
          <View style={styles.badge}>
            <Text style={styles.badgeText}>UK TRANSPORT MARKETPLACE</Text>
          </View>
        </View>

        <Text style={styles.headline}>{COMPANY.tagline}</Text>
        <Text style={styles.sub}>{COMPANY.description}</Text>

        <View style={styles.heroCard}>
          <Image source={{ uri: HERO_IMAGE }} style={styles.heroImg} contentFit="cover" transition={250} />
          <LinearGradient colors={gradients.scrim} style={styles.heroScrim} />
          <View style={styles.heroTag}>
            <Ionicons name="shield-checkmark" size={15} color="#fff" />
            <Text style={styles.heroTagText}>Verified drivers • Insured • Nationwide</Text>
          </View>
        </View>

        <View style={styles.badges}>
          {TRUST_BADGES.slice(0, 6).map((b) => (
            <View key={b.label} style={styles.trust}>
              <Ionicons name={b.icon as any} size={15} color="#9CC4F2" />
              <Text style={styles.trustText}>{b.label}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
          <Button title="Get Started" icon="arrow-forward" onPress={() => router.push("/(auth)/sign-up")} testID="welcome-get-started" />
          <Button title="I already have an account" variant="ghost" onPress={() => router.push("/(auth)/sign-in")} testID="welcome-sign-in" style={{ backgroundColor: "rgba(255,255,255,0.12)" }} />
        </View>

        <Text style={styles.footer}>{COMPANY.name} · {COMPANY.phoneDisplay} · {COMPANY.tradingAddress}</Text>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xxl },
  badge: { backgroundColor: "rgba(255,255,255,0.14)", paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  badgeText: { color: "#cfe0f7", fontFamily: fonts.semibold, fontSize: 10, letterSpacing: 0.5 },
  headline: { color: "#fff", fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  sub: { color: "rgba(255,255,255,0.82)", fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, marginTop: spacing.md },
  heroCard: { height: 200, borderRadius: radius.xl, overflow: "hidden", marginTop: spacing.xl },
  heroImg: { width: "100%", height: "100%" },
  heroScrim: { ...StyleSheet.absoluteFillObject },
  heroTag: { position: "absolute", left: spacing.md, bottom: spacing.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(10,37,64,0.6)", paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill },
  heroTagText: { color: "#fff", fontFamily: fonts.semibold, fontSize: 12 },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xl },
  trust: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.08)", paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill },
  trustText: { color: "#e7eef9", fontFamily: fonts.medium, fontSize: 12 },
  footer: { color: "rgba(255,255,255,0.55)", fontFamily: fonts.regular, fontSize: 12, textAlign: "center", marginTop: spacing.xl },
});
