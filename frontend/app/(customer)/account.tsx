import { router } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Avatar, Badge, Button, Card, Divider, ListRow } from "@/src/components/ui";
import { ContactRow, WhatsAppActions } from "@/src/components/WhatsAppBar";
import { useAuth } from "@/src/context/AuthContext";
import { LEGAL } from "@/src/constants/legal";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function Account() {
  const { user, signOut } = useAuth();

  const doSignOut = async () => {
    await signOut();
    router.replace("/(auth)/welcome");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg }}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user?.name} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{user?.name}</Text>
              <Text style={styles.email}>{user?.email}</Text>
            </View>
            <Badge label="Customer" color={colors.brand} bg={colors.brandTint} icon="cube" />
          </View>
        </Card>

        <Card>
          <Text style={styles.h}>Contact {COMPANY.shortName}</Text>
          <ContactRow />
          <View style={{ marginTop: spacing.md }}>
            <WhatsAppActions />
          </View>
        </Card>

        <Card>
          <Text style={styles.h}>Company details</Text>
          <Detail icon="call" label="Phone" value={COMPANY.phoneDisplay} />
          <Detail icon="logo-whatsapp" label="WhatsApp" value={COMPANY.whatsappDisplay} />
          <Detail icon="mail" label="Email" value={COMPANY.email} />
          <Detail icon="business" label="Trading address" value={COMPANY.tradingAddress} />
          <Detail icon="document-text" label="Registered office" value={COMPANY.registeredOffice} />
          <Detail icon="finger-print" label="Company No." value={COMPANY.companyNo} last />
        </Card>

        <Card>
          <Text style={styles.h}>Legal & policies</Text>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow
                icon="shield-checkmark"
                title={l.title}
                onPress={() => router.push(`/legal/${l.slug}` as any)}
                testID={`legal-${l.slug}`}
              />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Button title="Sign out" icon="log-out" variant="ghost" onPress={doSignOut} testID="sign-out" />
        <Text style={styles.footer}>{COMPANY.name}{"\n"}{COMPANY.tagline}</Text>
      </ScrollView>
    </View>
  );
}

function Detail({ icon, label, value, last }: { icon: string; label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.detail, !last && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
      <Ionicons name={icon as any} size={18} color={colors.brand} style={{ width: 24 }} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 18, color: colors.text },
  email: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.md },
  detail: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md },
  detailLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, width: 110 },
  detailValue: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: colors.text, textAlign: "right" },
  footer: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.md, lineHeight: 18 },
});
