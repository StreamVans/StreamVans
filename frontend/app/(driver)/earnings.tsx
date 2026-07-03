import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, KPICard, SectionTitle } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { connectLoginLink, connectOnboard, connectStatus } from "@/src/api/client";
import { gbp } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverEarnings() {
  const toast = useToast();
  const { profile } = useAuth();
  const [connect, setConnect] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => { connectStatus().then(setConnect).catch(() => setConnect(null)); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const onboard = async () => {
    setBusy(true);
    try {
      const { url } = await connectOnboard();
      await WebBrowser.openBrowserAsync(url);
      load();
    } catch (e: any) { toast.show(e.message || "Could not start payout setup", "error"); }
    finally { setBusy(false); }
  };
  const dashboard = async () => {
    setBusy(true);
    try { const { url } = await connectLoginLink(); await WebBrowser.openBrowserAsync(url); }
    catch (e: any) { toast.show(e.message || "Could not open dashboard", "error"); }
    finally { setBusy(false); }
  };

  const payoutsEnabled = connect?.payoutsEnabled;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Earnings" subtitle={`${profile?.badge || ""} · ${profile?.rating || 0}★`} variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}><KPICard label="Total earned" value={gbp(profile?.totalEarnings)} icon="wallet" color={colors.success} bg={colors.successTint} /></View>
          <View style={{ flex: 1 }}><KPICard label="Jobs done" value={profile?.completedJobs ?? 0} icon="checkmark-done" color={colors.accent} bg={colors.accentTint} /></View>
        </View>

        <SectionTitle title="Payouts (Stripe Connect)" />
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md }}>
            <Ionicons name={payoutsEnabled ? "checkmark-circle" : "alert-circle"} size={22} color={payoutsEnabled ? colors.success : colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cTitle}>{payoutsEnabled ? "Payouts active" : connect?.connected ? "Setup incomplete" : "Not set up"}</Text>
              <Text style={styles.cSub}>
                {payoutsEnabled ? "You'll be paid 95% automatically when a job completes." : "Connect a Stripe account to receive automatic payouts (95% of each job)."}
              </Text>
            </View>
            {payoutsEnabled && <Badge label="Ready" color={colors.success} bg={colors.successTint} icon="cash" />}
          </View>
          {!payoutsEnabled && <Button title={connect?.connected ? "Finish payout setup" : "Set up payouts"} variant="driver" icon="card" onPress={onboard} loading={busy} />}
          {connect?.connected && <Button title="Open Stripe dashboard" variant="outline" icon="open" onPress={dashboard} loading={busy} style={{ marginTop: spacing.sm }} />}
        </Card>
        <Text style={styles.note}>StreamVans keeps a 5% commission on each completed marketplace job. The remaining 95% is transferred to your connected account.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  cSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 17 },
});
