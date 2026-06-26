import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import { Card, IconCircle, SectionTitle } from "@/src/components/ui";
import { WhatsAppActions } from "@/src/components/WhatsAppBar";
import { useAuth } from "@/src/context/AuthContext";
import { SERVICES } from "@/src/constants/serviceImages";
import { COMPANY, FLEET, HOW_IT_WORKS_CUSTOMER, SERVICE_AREAS, TRUST_BADGES } from "@/src/constants/company";
import { colors, fonts, fontSize, gradients, radius, shadow, spacing } from "@/src/theme/theme";

export default function CustomerHome() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Sticky brand header */}
      <LinearGradient colors={gradients.navy} style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.hello}>Hi, {user?.name?.split(" ")[0] || "there"}</Text>
            <Text style={styles.helloSub}>Where are we moving today?</Text>
          </View>
          <Pressable style={styles.bell} onPress={() => router.push("/(customer)/account")} testID="home-account">
            <Ionicons name="person-circle" size={28} color="#fff" />
          </Pressable>
        </View>

        <Pressable style={styles.quoteCta} onPress={() => router.push("/(customer)/new-booking" as any)} testID="home-get-quote">
          <View style={styles.quoteIcon}>
            <Ionicons name="calculator" size={20} color={colors.brand} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.quoteTitle}>Get an instant quote</Text>
            <Text style={styles.quoteSub}>Removals, delivery, van hire & more</Text>
          </View>
          <Ionicons name="arrow-forward-circle" size={26} color="#fff" />
        </Pressable>
      </LinearGradient>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.xxxl }}>
        {/* Quick actions */}
        <View style={styles.quickRow}>
          <QuickAction icon="cube" label="Book now" color={colors.brand} bg={colors.brandTint} onPress={() => router.push("/(customer)/new-booking" as any)} testID="quick-book" />
          <QuickAction icon="megaphone" label="Post a job" color={colors.accent} bg={colors.accentTint} onPress={() => router.push("/(customer)/marketplace" as any)} testID="quick-post" />
          <QuickAction icon="navigate" label="Track" color={colors.success} bg={colors.successTint} onPress={() => router.push("/(customer)/bookings" as any)} testID="quick-track" />
        </View>

        {/* Services */}
        <View style={styles.section}>
          <SectionTitle title="Our services" />
          <View style={styles.grid}>
            {SERVICES.map((s) => (
              <Pressable key={s.key} style={styles.serviceCard} onPress={() => router.push(`/(customer)/service/${s.key}` as any)} testID={`service-${s.key}`}>
                <IconCircle name={s.icon} size={42} />
                <Text style={styles.serviceTitle}>{s.title}</Text>
                <Text style={styles.serviceTag} numberOfLines={2}>{s.tagline}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Fleet */}
        <View style={[styles.section, { paddingHorizontal: 0 }]}>
          <View style={{ paddingHorizontal: spacing.lg }}>
            <SectionTitle title="Our fleet" />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg }}>
            {FLEET.map((f) => (
              <View key={f.key} style={styles.fleetCard}>
                <Image source={{ uri: f.image }} style={styles.fleetImg} contentFit="cover" transition={200} />
                <View style={{ padding: spacing.md }}>
                  <Text style={styles.fleetName} numberOfLines={1}>{f.name}</Text>
                  <Text style={styles.fleetSpec} numberOfLines={1}>{f.spec}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* How it works */}
        <View style={styles.section}>
          <SectionTitle title="How it works" />
          <Card>
            {HOW_IT_WORKS_CUSTOMER.map((step, i) => (
              <View key={step} style={styles.stepRow}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{i + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </Card>
        </View>

        {/* Trust */}
        <View style={styles.section}>
          <View style={styles.trustWrap}>
            {TRUST_BADGES.map((b) => (
              <View key={b.label} style={styles.trustChip}>
                <Ionicons name={b.icon as any} size={14} color={colors.brand} />
                <Text style={styles.trustText}>{b.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Service areas */}
        <View style={styles.section}>
          <SectionTitle title="Service areas" />
          <Text style={styles.areaIntro}>Based in {COMPANY.tradingAddress}, serving all of the UK.</Text>
          <View style={styles.areaWrap}>
            {SERVICE_AREAS.map((a) => (
              <View key={a} style={styles.areaChip}>
                <Text style={styles.areaText}>{a}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* WhatsApp */}
        <View style={styles.section}>
          <SectionTitle title="Talk to us" />
          <WhatsAppActions />
        </View>

        <Text style={styles.footer}>{COMPANY.name} · {COMPANY.phoneDisplay}{"\n"}Reg. Office {COMPANY.registeredOffice} · Co. No. {COMPANY.companyNo}</Text>
      </ScrollView>
    </View>
  );
}

function QuickAction({ icon, label, color, bg, onPress, testID }: any) {
  return (
    <Pressable style={[styles.quick, shadow.soft]} onPress={onPress} testID={testID}>
      <IconCircle name={icon} color={color} bg={bg} size={40} />
      <Text style={styles.quickLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  hello: { fontFamily: fonts.display, fontSize: 24, color: "#fff", letterSpacing: -0.5 },
  helloSub: { fontFamily: fonts.regular, fontSize: 14, color: "rgba(255,255,255,0.75)", marginTop: 2 },
  bell: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  quoteCta: { flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: "rgba(255,255,255,0.13)", borderRadius: radius.lg, padding: spacing.md, marginTop: spacing.lg },
  quoteIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  quoteTitle: { fontFamily: fonts.semibold, fontSize: 16, color: "#fff" },
  quoteSub: { fontFamily: fonts.regular, fontSize: 13, color: "rgba(255,255,255,0.75)", marginTop: 1 },

  quickRow: { flexDirection: "row", gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.lg },
  quick: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, paddingVertical: spacing.lg, alignItems: "center", gap: spacing.sm },
  quickLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },

  section: { paddingHorizontal: spacing.lg, marginTop: spacing.xl },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  serviceCard: { width: "47.5%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, ...shadow.soft },
  serviceTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, marginTop: spacing.md },
  serviceTag: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },

  fleetCard: { width: 240, backgroundColor: colors.surface, borderRadius: radius.lg, overflow: "hidden", ...shadow.soft },
  fleetImg: { width: "100%", height: 130 },
  fleetName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  fleetSpec: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },

  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  stepNum: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  stepNumText: { fontFamily: fonts.bold ? fonts.display : fonts.semibold, fontSize: 13, color: colors.brand },
  stepText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },

  trustWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  trustChip: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.surface, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border },
  trustText: { fontFamily: fonts.medium, fontSize: 12, color: colors.text },

  areaIntro: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md, marginTop: -spacing.sm },
  areaWrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  areaChip: { backgroundColor: colors.brandTint, paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.pill },
  areaText: { fontFamily: fonts.medium, fontSize: 12, color: colors.brandDark },

  footer: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, textAlign: "center", marginTop: spacing.xxl, paddingHorizontal: spacing.lg, lineHeight: 16 },
});
