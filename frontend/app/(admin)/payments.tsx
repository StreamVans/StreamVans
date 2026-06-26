import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { gbp, timeAgo } from "@/src/utils/format";
import { colors, fonts, fontSize, spacing } from "@/src/theme/theme";

const TYPE_META: Record<string, { icon: string; color: string; label: string }> = {
  deposit: { icon: "arrow-down-circle", color: colors.success, label: "Deposit" },
  balance: { icon: "arrow-down-circle", color: colors.success, label: "Balance" },
  payout: { icon: "arrow-up-circle", color: colors.accent, label: "Driver payout" },
  refund: { icon: "return-up-back", color: colors.error, label: "Refund" },
};

export default function AdminPayments() {
  const toast = useToast();
  const [payments, setPayments] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const r = await api("/admin/payments");
      setPayments(r.payments || []);
      setSummary(r.summary || {});
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const markPaid = async (id: string) => {
    try {
      await api(`/admin/payments/${id}/payout`, { method: "POST" });
      toast.show("Payout marked as paid", "success");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Payments" subtitle="Deposits, balances & payouts" />
      {loading ? (
        <Loader />
      ) : (
        <FlatList
          data={payments}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          ListHeaderComponent={
            <View style={{ flexDirection: "row", gap: spacing.md, marginBottom: spacing.lg }}>
              <Card flat style={{ flex: 1, backgroundColor: colors.successTint }}>
                <Text style={[styles.sumValue, { color: colors.success }]}>{gbp(summary.deposits)}</Text>
                <Text style={styles.sumLabel}>Deposits collected</Text>
              </Card>
              <Card flat style={{ flex: 1, backgroundColor: colors.accentTint }}>
                <Text style={[styles.sumValue, { color: colors.accentDeep }]}>{gbp(summary.payouts_due)}</Text>
                <Text style={styles.sumLabel}>Payouts due</Text>
              </Card>
            </View>
          }
          renderItem={({ item }) => {
            const m = TYPE_META[item.type] || TYPE_META.deposit;
            return (
              <Card flat style={{ marginBottom: spacing.sm }} testID={`payment-${item.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <Ionicons name={m.icon as any} size={26} color={m.color} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pTitle}>{m.label} · {gbp(item.amount)}</Text>
                    <Text style={styles.pSub}>{item.reference} · {item.customer_name} · {timeAgo(item.created_at)}</Text>
                  </View>
                  {item.type === "payout" && item.status === "pending" ? (
                    <Button title="Mark paid" small full={false} onPress={() => markPaid(item.id)} testID={`payout-${item.id}`} />
                  ) : (
                    <Badge label={item.status} color={item.status === "paid" ? colors.success : colors.warning} bg={item.status === "paid" ? colors.successTint : colors.warningTint} />
                  )}
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={<EmptyState icon="card-outline" title="No payments yet" subtitle="Deposits and payouts will appear here." />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  sumValue: { fontFamily: fonts.display, fontSize: 22 },
  sumLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  pTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  pSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});
