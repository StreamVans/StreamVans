import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Card, Divider, ListRow, SectionTitle } from "@/src/components/ui";
import { COMPANY } from "@/src/constants/company";
import { LEGAL } from "@/src/constants/legal";
import { colors, fonts, spacing } from "@/src/theme/theme";

const FACTS = [
  { icon: "call", label: "Phone", value: COMPANY.phoneDisplay, onPress: () => Linking.openURL(`tel:${COMPANY.phoneDial}`) },
  { icon: "logo-whatsapp", label: "WhatsApp", value: COMPANY.whatsappDisplay, onPress: () => Linking.openURL(`https://wa.me/${COMPANY.whatsapp}`) },
  { icon: "mail", label: "Email", value: COMPANY.email, onPress: () => Linking.openURL(`mailto:${COMPANY.email}`) },
  { icon: "globe", label: "Website", value: COMPANY.website, onPress: () => Linking.openURL(COMPANY.websiteUrl) },
  { icon: "location", label: "Trading from", value: COMPANY.tradingAddress },
  { icon: "business", label: "Registered office", value: COMPANY.registeredOffice },
  { icon: "document-text", label: "Company number", value: COMPANY.companyNo },
];

/** Public About page — company facts, cover, and every policy in one place. */
export default function AboutScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="about-screen">
      <ScreenHeader title="About StreamVans" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card>
          <Text style={styles.lead}>{COMPANY.tagline}</Text>
          <Text style={styles.body}>{COMPANY.description}</Text>
        </Card>

        <SectionTitle title="Contact & company" />
        <Card>
          {FACTS.map((f, i) => (
            <View key={f.label}>
              <ListRow icon={f.icon} title={f.value} subtitle={f.label} onPress={f.onPress} right={f.onPress ? undefined : null} testID={`about-${f.label.toLowerCase().replace(/\s+/g, "-")}`} />
              {i < FACTS.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <SectionTitle title="Insurance cover" />
        <Card>
          <Row label="Goods in Transit (removals)" value={COMPANY.insurance.goodsInTransit} />
          <Row label="Cargo cover (logistics)" value={COMPANY.insurance.cargo} />
          <Row label="Public Liability" value={COMPANY.insurance.publicLiability} />
          <Row label="Employers' Liability" value={COMPANY.insurance.employersLiability} last />
        </Card>

        <SectionTitle title="Policies" />
        <Card>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow icon="document-text" title={l.title} onPress={() => router.push(`/legal/${l.slug}` as any)} testID={`about-policy-${l.slug}`} />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Text style={styles.staff} onPress={() => router.push("/(auth)/staff-login")} accessibilityRole="link" testID="about-staff">Staff sign in</Text>
      </ScrollView>
    </View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { fontFamily: fonts.heading, fontSize: 16, color: colors.brandDark, marginBottom: spacing.sm },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary, flex: 1 },
  rowValue: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  staff: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted, textAlign: "center", paddingVertical: spacing.md },
});
