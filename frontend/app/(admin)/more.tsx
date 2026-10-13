import React from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, ListRow, SectionTitle } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { SITE_ORIGIN } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Admin → More: bookings, finance, courier settings, activity and the full web dashboard. */
export default function AdminMore() {
  const { signOut, profile } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="More" subtitle={profile?.email || "Staff"} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <SectionTitle title="Operations" />
        <Card style={{ marginBottom: spacing.md }}>
          <ListRow icon="calendar" title="Bookings" subtitle="Direct bookings · status · calendar sync" onPress={() => router.push("/(admin)/bookings")} testID="more-bookings" />
          <ListRow icon="cash" iconColor={colors.success} iconBg={colors.successTint} title="Finance" subtitle="Payouts · refunds · disputes" onPress={() => router.push("/(admin)/finance")} testID="more-finance" />
          <ListRow icon="settings" iconColor={colors.brandDark} iconBg={colors.surfaceSubtle} title="Courier settings" subtitle="Partners · depots · delivery areas" onPress={() => router.push("/(admin)/courier/settings")} testID="more-courier-settings" />
          <ListRow icon="chatbox-ellipses" iconColor={colors.accent} iconBg={colors.accentTint} title="Messages log" subtitle="SMS & WhatsApp sent via Twilio · delivery status" onPress={() => router.push("/(admin)/messages")} testID="more-messages" />
        </Card>

        <SectionTitle title="Full web dashboard" />
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.note}>Bulk manifest processing, partner configuration, financial reconciliation and advanced reporting live in the staff web portal — same data, same login.</Text>
          <Button title="Open staff portal" icon="open-outline" variant="outline" onPress={() => Linking.openURL(`${SITE_ORIGIN}/staff`)} style={{ marginTop: spacing.sm }} testID="more-web-portal" />
        </Card>

        <Button title="Sign out" icon="log-out" variant="ghost" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="more-signout" />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
});
