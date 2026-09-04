import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Card, EmptyState, Loader } from "@/src/components/ui";
import { myBids } from "@/src/api/client";
import { gbp, jobStatusMeta, titleCase } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function MyBids() {
  const [bids, setBids] = useState<any[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { myBids().then(setBids).catch(() => setBids([])); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (bids === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="My Bids" variant="driver" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="My Bids" subtitle="Track your submitted bids" variant="driver" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {bids.length === 0 ? (
          <EmptyState icon="pricetags-outline" title="No bids yet" subtitle="Browse available jobs and place your first bid." />
        ) : (
          bids.map((b) => {
            const sm = jobStatusMeta(b.jobStatus);
            const job = b.job;
            return (
              <Card key={b.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{job?.jobType || "Job"}</Text>
                    {job ? <Text style={styles.meta}>{job.pickupArea} → {job.deliveryArea} · {job.date || "flexible"}</Text> : <Text style={styles.meta}>Job booked to you 🎉</Text>}
                  </View>
                  {b.won ? <Badge label="Won" color={colors.success} bg={colors.successTint} icon="trophy" /> : <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />}
                </View>
                {b.message ? <Text style={styles.msg}>&ldquo;{b.message}&rdquo;</Text> : null}
                <View style={styles.footer}>
                  <Text style={styles.status}>Bid {titleCase(b.status)}</Text>
                  <Text style={styles.amt}>{gbp(b.amount)}</Text>
                </View>
                {b.won && <Text style={styles.wonHint}>See the &ldquo;My Jobs&rdquo; tab to update status & view customer details.</Text>}
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  msg: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm, fontStyle: "italic" },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  status: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  amt: { fontFamily: fonts.display, fontSize: 16, color: colors.accent },
  wonHint: { fontFamily: fonts.medium, fontSize: 12, color: colors.success, marginTop: spacing.sm },
});
