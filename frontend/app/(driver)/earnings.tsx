import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Card, KPICard, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { gbp, serviceLabel, formatDateShort } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function Earnings() {
  const toast = useToast();
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setD(await api("/driver/earnings"));
    } catch (e: any) {
      toast.show(e.message || "Could not load earnings", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !d) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Earnings" variant="driver" />
        <Loader />
      </View>
    );
  }

  const max = Math.max(1, ...(d.recent || []).map((r: any) => r.quote_amount));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Earnings" subtitle="Your StreamVans payouts" variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card style={{ backgroundColor: colors.brandDark }}>
          <Text style={styles.netLabel}>Net earnings (after 5%)</Text>
          <Text style={styles.net}>{gbp(d.net)}</Text>
          <View style={styles.payoutRow}>
            <Ionicons name="time" size={15} color="#9CC4F2" />
            <Text style={styles.payoutText}>Payout due: {gbp(d.payout_due)}</Text>
          </View>
        </Card>

        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <KPICard label="Completed jobs" value={d.completed_jobs} icon="checkmark-done" color={colors.success} bg={colors.successTint} />
          <KPICard label="Gross pay" value={gbp(d.gross_pay)} icon="cash" color={colors.brand} bg={colors.brandTint} />
        </View>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <KPICard label="StreamVans 5%" value={gbp(d.commission)} icon="remove-circle" color={colors.accent} bg={colors.accentTint} />
          <KPICard label="You keep (95%)" value={gbp(d.net)} icon="wallet" color={colors.success} bg={colors.successTint} />
        </View>

        <Card>
          <Text style={styles.h}>How commission works</Text>
          <Text style={styles.muted}>
            StreamVans charges a flat {COMPANY.commissionPct} commission on completed jobs — you keep {COMPANY.driverKeepPct}. Earnings are released after the customer confirms completion. No monthly fees, free to join.
          </Text>
        </Card>

        <Card>
          <Text style={styles.h}>Recent completed jobs</Text>
          {(d.recent || []).length === 0 ? (
            <Text style={styles.muted}>No completed jobs yet. Accept and complete jobs to start earning.</Text>
          ) : (
            (d.recent || []).map((r: any) => (
              <View key={r.id} style={styles.jobRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.jobTitle}>{serviceLabel(r.service)} · {r.reference}</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${(r.quote_amount / max) * 100}%` }]} />
                  </View>
                </View>
                <Text style={styles.jobAmt}>{gbp(r.quote_amount * 0.95)}</Text>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  netLabel: { fontFamily: fonts.medium, fontSize: 13, color: "rgba(255,255,255,0.7)" },
  net: { fontFamily: fonts.display, fontSize: 34, color: "#fff", marginTop: 4 },
  payoutRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm },
  payoutText: { fontFamily: fonts.medium, fontSize: 13, color: "#cfe0f7" },
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.sm },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 21 },
  jobRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  jobTitle: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, marginBottom: 6 },
  barTrack: { height: 8, backgroundColor: colors.surfaceSubtle, borderRadius: 4, overflow: "hidden" },
  barFill: { height: 8, backgroundColor: colors.accent, borderRadius: 4 },
  jobAmt: { fontFamily: fonts.semibold, fontSize: 14, color: colors.success },
});
