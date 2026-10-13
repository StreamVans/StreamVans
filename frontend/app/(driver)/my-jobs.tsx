import React, { useCallback, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { LiveLocationShare } from "@/src/components/LiveLocationShare";
import { driverMyJobs, driverUpdateJobStatus } from "@/src/api/client";
import { openMaps } from "@/src/utils/maps";
import { gbp, jobStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

const NEXT: Record<string, { status: string; label: string; icon: string }> = {
  accepted: { status: "en_route", label: "Start job (En route)", icon: "navigate" },
  en_route: { status: "loading", label: "Arrived — Loading", icon: "cube" },
  loading: { status: "delivered", label: "Mark as Delivered", icon: "checkmark-done" },
};

export default function DriverMyJobs() {
  const toast = useToast();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => { driverMyJobs().then(setJobs).catch(() => setJobs([])); }, []);
  usePolling(load, 12000);

  const advance = async (jobId: string, status: string) => {
    setBusy(jobId);
    try { await driverUpdateJobStatus(jobId, status); toast.show("Status updated", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  if (jobs === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="My Jobs" variant="driver" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="My Jobs" subtitle="Jobs booked to you" variant="driver" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {jobs.length === 0 ? (
          <EmptyState icon="cube-outline" title="No booked jobs yet" subtitle="Win a bid and your jobs will appear here with full details." />
        ) : (
          jobs.map((j) => {
            const sm = jobStatusMeta(j.status);
            const next = NEXT[j.status];
            return (
              <Card key={j.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{j.jobType}</Text>
                    <Text style={styles.meta}>{j.date || "Flexible"} · {j.timePreference || ""}</Text>
                  </View>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                </View>

                <View style={styles.addr}>
                  <Ionicons name="location" size={14} color={colors.brand} />
                  <Text style={styles.addrText}>{j.pickupFull || j.pickupArea}</Text>
                </View>
                <View style={styles.addr}>
                  <Ionicons name="flag" size={14} color={colors.accent} />
                  <Text style={styles.addrText}>{j.deliveryFull || j.deliveryArea}</Text>
                </View>

                <View style={styles.customer}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.custName}>{j.customerName}</Text>
                    <Text style={styles.meta}>Earnings: {gbp(j.driverEarnings)} · Payout {j.payoutStatus || "—"}</Text>
                  </View>
                  {j.customerPhone && (
                    <Button small title="Call" icon="call" variant="driver" full={false} onPress={() => Linking.openURL(`tel:${j.customerPhone}`)} />
                  )}
                  <Button small title="Chat" icon="chatbubbles" variant="ghost" full={false} onPress={() => router.push(`/(driver)/chat/${j.id}`)} style={{ marginLeft: 6 }} testID={`chat-${j.id}`} />
                </View>

                {["accepted", "en_route", "loading"].includes(j.status) && (
                  <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
                    <Button small title="To pickup" icon="navigate" variant="outline" onPress={() => openMaps(j.pickupFull || j.pickupArea)} style={{ flex: 1 }} testID={`nav-pickup-${j.id}`} />
                    <Button small title="To drop-off" icon="flag" variant="outline" onPress={() => openMaps(j.deliveryFull || j.deliveryArea)} style={{ flex: 1 }} testID={`nav-dropoff-${j.id}`} />
                  </View>
                )}

                {next && (
                  <Button title={next.label} variant="driver" icon={next.icon} onPress={() => advance(j.id, next.status)} loading={busy === j.id} style={{ marginTop: spacing.md }} testID={`advance-${j.id}`} />
                )}
                {["en_route", "loading"].includes(j.status) && <LiveLocationShare jobId={j.id} />}
                {j.status === "delivered" && <Text style={styles.waiting}>Waiting for the customer to confirm completion & release your payout.</Text>}
                {j.status === "completed" && <Text style={styles.done}>✅ Completed · {j.payoutStatus === "paid" ? "Paid out" : "Payout pending"}</Text>}
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  addr: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  addrText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, flex: 1 },
  customer: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  custName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  waiting: { fontFamily: fonts.medium, fontSize: 12, color: colors.warning, marginTop: spacing.md, lineHeight: 17 },
  done: { fontFamily: fonts.semibold, fontSize: 13, color: colors.success, marginTop: spacing.md },
});
