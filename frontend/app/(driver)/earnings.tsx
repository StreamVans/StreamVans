import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, KPICard, SectionTitle } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { connectLoginLink, connectOnboard, connectStatus, driverStats } from "@/src/api/client";
import { gbp } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

function fmtResponse(mins: number | null) {
  if (mins == null) return "—";
  if (mins < 60) return `${mins}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / (60 * 24))}d`;
}

export default function DriverEarnings() {
  const toast = useToast();
  const { profile } = useAuth();
  const [connect, setConnect] = useState<any>(null);
  const [stats, setStats] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    connectStatus().then(setConnect).catch(() => setConnect(null));
    driverStats().then(setStats).catch(() => setStats(null));
  }, []);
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

        <SectionTitle title="Performance" />
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}><KPICard label="Bid win rate" value={stats ? `${stats.winRate}%` : "—"} hint={stats ? `${stats.wonBids}/${stats.totalBids} bids won` : undefined} icon="trophy" color={colors.brand} bg={colors.brandTint} /></View>
          <View style={{ flex: 1 }}><KPICard label="Avg response" value={stats ? fmtResponse(stats.avgResponseMinutes) : "—"} hint="job posted → your bid" icon="flash" color={colors.accent} bg={colors.accentTint} /></View>
        </View>

        <SectionTitle title="Rating trend" />
        <Card>
          {stats?.ratingTrend?.length ? (
            <>
              <View style={styles.trendRow} testID="rating-trend">
                {stats.ratingTrend.map((r: any, i: number) => (
                  <View key={i} style={styles.trendItem}>
                    <Text style={styles.trendVal}>{r.rating}★</Text>
                    <View style={[styles.trendBar, { height: 8 + (r.rating / 5) * 44, backgroundColor: r.rating >= 4 ? colors.success : r.rating >= 3 ? colors.warning : colors.error }]} />
                    <Text style={styles.trendDate}>{(r.date || "").slice(5)}</Text>
                  </View>
                ))}
              </View>
              <Text style={styles.trendMeta}>Overall {stats.rating}★ from {stats.reviewCount} reviews</Text>
            </>
          ) : (
            <Text style={styles.emptyStats}>No ratings yet — complete jobs and customer ratings will chart here.</Text>
          )}
        </Card>

        <SectionTitle title="Monthly history" />
        <Card>
          {stats?.monthly?.length ? stats.monthly.map((m: any) => (
            <View key={m.month} style={styles.monthRow}>
              <Text style={styles.monthLabel}>{m.month}</Text>
              <Text style={styles.monthJobs}>{m.completed} job{m.completed === 1 ? "" : "s"}</Text>
              <Text style={styles.monthEarn}>{gbp(m.earnings)}</Text>
            </View>
          )) : <Text style={styles.emptyStats}>Completed jobs will appear here month by month.</Text>}
        </Card>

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
  trendRow: { flexDirection: "row", alignItems: "flex-end", gap: 6, justifyContent: "space-between" },
  trendItem: { flex: 1, alignItems: "center", gap: 3 },
  trendVal: { fontFamily: fonts.semibold, fontSize: 10, color: colors.textSecondary },
  trendBar: { width: "70%", maxWidth: 26, borderRadius: radius.sm },
  trendDate: { fontFamily: fonts.regular, fontSize: 9, color: colors.textMuted },
  trendMeta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, textAlign: "center" },
  emptyStats: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  monthRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  monthLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, flex: 1 },
  monthJobs: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginRight: spacing.lg },
  monthEarn: { fontFamily: fonts.heading, fontSize: 13, color: colors.success },
});
