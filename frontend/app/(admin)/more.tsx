import React, { useCallback, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { adminDisputes, adminMarkPayout, adminMarkRefund, adminPayouts, adminRefunds, adminResolveDispute } from "@/src/api/client";
import { gbp, titleCase } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Tab = "payouts" | "refunds" | "disputes";

export default function AdminFinance() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("payouts");
  const [data, setData] = useState<Record<Tab, any[]>>({ payouts: [], refunds: [], disputes: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [p, r, d] = await Promise.all([adminPayouts(), adminRefunds(), adminDisputes()]);
      setData({ payouts: p, refunds: r, disputes: d });
    } catch { /* ignore */ } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const releasePayout = async (id: string) => {
    setBusy(id);
    try { const r = await adminMarkPayout(id); toast.show(`Payout released (${r.method})`, "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const markRefund = async (id: string) => {
    setBusy(id);
    try { const r = await adminMarkRefund(id); toast.show(`Refund processed (${r.method})`, "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const resolve = (id: string) => {
    Alert.alert("Resolve dispute", "Mark this dispute as resolved?", [
      { text: "Cancel", style: "cancel" },
      { text: "Resolve", onPress: async () => {
        setBusy(id);
        try { await adminResolveDispute(id, "Resolved by staff via app"); toast.show("Dispute resolved", "success"); load(); }
        catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
      } },
    ]);
  };

  const list = data[tab];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Finance" subtitle="Payouts · Refunds · Disputes" />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <Segmented
          options={[
            { key: "payouts", label: `Payouts (${data.payouts.length})` },
            { key: "refunds", label: `Refunds (${data.refunds.length})` },
            { key: "disputes", label: `Disputes (${data.disputes.length})` },
          ]}
          value={tab}
          onChange={(k) => setTab(k as Tab)}
        />
      </View>
      {loading ? <Loader /> : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
        >
          {list.length === 0 && <EmptyState icon="cash-outline" title={`No ${tab}`} subtitle="Nothing needs action right now." />}

          {tab === "payouts" && list.map((j) => (
            <Card key={j.id} style={{ marginBottom: spacing.md }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{j.jobType}</Text>
                  <Text style={styles.meta}>{j.driver?.name} · earns {gbp(j.driverEarnings)} · fee {gbp(j.commission)}</Text>
                </View>
                <Badge label={titleCase(j.payoutStatus)} color={j.payoutStatus === "paid" ? colors.success : colors.warning} bg={j.payoutStatus === "paid" ? colors.successTint : colors.warningTint} icon="cash" />
              </View>
              {j.payoutStatus === "due" && <Button small title={`Release payout · ${gbp(j.driverEarnings)}`} icon="send" variant="success" onPress={() => releasePayout(j.id)} loading={busy === j.id} style={{ marginTop: spacing.sm }} />}
            </Card>
          ))}

          {tab === "refunds" && list.map((j) => (
            <Card key={j.id} style={{ marginBottom: spacing.md }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{j.jobType}</Text>
                  <Text style={styles.meta}>{j.customerName} · {gbp(j.acceptedAmount)}</Text>
                </View>
                <Badge label={titleCase(j.refundStatus)} color={j.refundStatus === "refunded" ? colors.success : colors.error} bg={j.refundStatus === "refunded" ? colors.successTint : colors.errorTint} icon="return-down-back" />
              </View>
              {j.refundStatus === "due" && <Button small title="Mark refunded" icon="checkmark" variant="outline" onPress={() => markRefund(j.id)} loading={busy === j.id} style={{ marginTop: spacing.sm }} />}
            </Card>
          ))}

          {tab === "disputes" && list.map((j) => (
            <Card key={j.id} style={{ marginBottom: spacing.md }}>
              <Text style={styles.title}>{j.jobType}</Text>
              <Text style={styles.meta}>{j.customerName} · {gbp(j.acceptedAmount)} · {j.driver?.name || "no driver"}</Text>
              <Text style={styles.dispute}>&ldquo;{j.dispute?.reason || j.dispute?.details}&rdquo; — {j.dispute?.by || "customer"}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm }}>
                <Badge label={titleCase(j.dispute?.status || "open")} color={j.dispute?.status === "resolved" ? colors.success : colors.error} bg={j.dispute?.status === "resolved" ? colors.successTint : colors.errorTint} icon="warning" />
                {j.dispute?.status !== "resolved" && <Button small title="Resolve" icon="checkmark-done" onPress={() => resolve(j.id)} loading={busy === j.id} />}
              </View>
            </Card>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  dispute: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm, fontStyle: "italic" },
});
