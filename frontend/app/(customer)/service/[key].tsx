import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";

import { Button, Card } from "@/src/components/ui";
import { WhatsAppActions } from "@/src/components/WhatsAppBar";
import { SERVICES, getServiceImage } from "@/src/constants/serviceImages";
import { COMPANY } from "@/src/constants/company";
import { LEGAL, getLegal } from "@/src/constants/legal";
import { colors, fonts, fontSize, gradients, radius, spacing } from "@/src/theme/theme";

export default function ServiceDetail() {
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const service = SERVICES.find((s) => s.key === key) || SERVICES[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxxl }} showsVerticalScrollIndicator={false}>
        <View style={{ height: 230 }}>
          <Image source={{ uri: getServiceImage(service.key) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
          <LinearGradient colors={gradients.scrim} style={StyleSheet.absoluteFill} />
          <View style={[styles.heroTop, { paddingTop: insets.top + spacing.sm }]}>
            <Button title="Back" icon="chevron-back" small full={false} variant="ghost" onPress={() => router.back()} style={{ backgroundColor: "rgba(255,255,255,0.18)" }} />
          </View>
          <View style={styles.heroBottom}>
            <View style={styles.iconChip}>
              <Ionicons name={service.icon as any} size={20} color="#fff" />
            </View>
            <Text style={styles.heroTitle}>{service.title}</Text>
            <Text style={styles.heroTag}>{service.tagline}</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.lg, gap: spacing.lg }}>
          <Card>
            <Text style={styles.desc}>{service.description}</Text>
            {service.price ? (
              <View style={styles.priceTag}>
                <Ionicons name="pricetag" size={15} color={colors.success} />
                <Text style={styles.priceText}>{service.price}</Text>
              </View>
            ) : null}
          </Card>

          <Card>
            <Text style={styles.h}>Included with this service</Text>
            {service.features.map((f) => (
              <View key={f} style={styles.featRow}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text style={styles.featText}>{f}</Text>
              </View>
            ))}
            <View style={styles.insBox}>
              <Ionicons name="shield-checkmark" size={16} color={colors.brand} />
              <Text style={styles.insText}>
                Insured cover where stated: Goods in Transit {COMPANY.insurance.goodsInTransit}, Cargo {COMPANY.insurance.cargo}, Public Liability {COMPANY.insurance.publicLiability}.
              </Text>
            </View>
          </Card>

          <Button title="Get a quote & book" icon="calculator" onPress={() => router.push(`/(customer)/new-booking?service=${service.key}` as any)} testID="service-book" />

          <Card>
            <Text style={styles.h}>Prefer to chat?</Text>
            <Text style={styles.muted}>Message StreamVans on WhatsApp for an urgent quote or to send item photos.</Text>
            <View style={{ marginTop: spacing.md }}>
              <WhatsAppActions />
            </View>
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  heroTop: { paddingHorizontal: spacing.lg, flexDirection: "row" },
  heroBottom: { position: "absolute", bottom: spacing.lg, left: spacing.lg, right: spacing.lg },
  iconChip: { width: 40, height: 40, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  heroTitle: { fontFamily: fonts.display, fontSize: 26, color: "#fff", letterSpacing: -0.5 },
  heroTag: { fontFamily: fonts.regular, fontSize: 14, color: "rgba(255,255,255,0.85)", marginTop: 4 },
  desc: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary, lineHeight: 22 },
  priceTag: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md, backgroundColor: colors.successTint, alignSelf: "flex-start", paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill },
  priceText: { fontFamily: fonts.semibold, fontSize: 14, color: colors.success },
  h: { fontFamily: fonts.heading, fontSize: fontSize.lg, color: colors.text, marginBottom: spacing.md },
  featRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 6 },
  featText: { fontFamily: fonts.medium, fontSize: 15, color: colors.text },
  insBox: { flexDirection: "row", gap: spacing.sm, backgroundColor: colors.brandTint, padding: spacing.md, borderRadius: radius.md, marginTop: spacing.md },
  insText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, color: colors.brandDark, lineHeight: 18 },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary },
});
