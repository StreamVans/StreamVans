import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Divider, ListRow } from "@/src/components/ui";
import { ContactRow } from "@/src/components/WhatsAppBar";
import { DeleteAccountCard } from "@/src/components/DeleteAccountCard";
import { SavedAddressesCard } from "@/src/components/SavedAddresses";
import { useAuth } from "@/src/context/AuthContext";
import { deleteCustomerAccount } from "@/src/api/client";
import { LEGAL } from "@/src/constants/legal";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function CustomerAccount() {
  const { profile, signOut } = useAuth();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" subtitle={profile?.email} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={styles.avatar}><Ionicons name="person" size={26} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{profile?.name || "Customer"}</Text>
              <Text style={styles.meta}>{profile?.phone || "—"}</Text>
              {profile?.address ? <Text style={styles.meta}>{profile.address}</Text> : null}
            </View>
          </View>
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Get in touch</Text>
          <ContactRow />
        </Card>

        <SavedAddressesCard />

        <Card>
          <Text style={styles.sectionTitle}>Support</Text>
          <ListRow icon="help-circle" title="Help & Support" onPress={() => router.push("/(customer)/support")} />
          <Divider />
          <ListRow icon="notifications" title="Notifications" onPress={() => router.push("/(customer)/notifications")} />
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Legal</Text>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow icon="document-text" title={l.title} onPress={() => router.push(`/legal/${l.slug}` as any)} />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Card flat>
          <Text style={styles.company}>{COMPANY.name}</Text>
          <Text style={styles.companyMeta}>Trading: {COMPANY.tradingAddress}</Text>
          <Text style={styles.companyMeta}>Reg. office: {COMPANY.registeredOffice}</Text>
          <Text style={styles.companyMeta}>Company No. {COMPANY.companyNo}</Text>
          <Text style={styles.companyMeta}>GIT {COMPANY.insurance.goodsInTransit} · Cargo {COMPANY.insurance.cargo} · PL {COMPANY.insurance.publicLiability} · EL {COMPANY.insurance.employersLiability}</Text>
        </Card>

        <Button title="Sign out" variant="outline" icon="log-out" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="signout" />

        <DeleteAccountCard onDelete={deleteCustomerAccount} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading, fontSize: 18, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginBottom: spacing.md },
  company: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: spacing.sm },
  companyMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 3, lineHeight: 17 },
});
