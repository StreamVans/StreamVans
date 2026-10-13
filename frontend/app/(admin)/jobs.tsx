import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { usePolling } from "@/src/hooks/use-polling";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { ReactivateJobSheet } from "@/src/components/ReactivateJobSheet";
import { adminCompleteJob, adminDeleteJob, adminListJobs } from "@/src/api/client";
import { gbp, jobStatusMeta, paymentMeta } from "@/src/utils/format";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function AdminJobs() {
  const toast = useToast();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [reactivate, setReactivate] = useState<any | null>(null);
  const load = useCallback(() => { adminListJobs().then(setJobs).catch(() => setJobs([])); }, []);
  usePolling(load, 15000);

  const complete = async (id: string) => {
    setBusy(id);
    try { await adminCompleteJob(id); toast.show("Job completed", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const remove = (id: string) => {
    confirmAction("Delete job", "This permanently removes the job and its bids.", async () => {
      setBusy(id);
      try { await adminDeleteJob(id); toast.show("Job deleted", "success"); load(); }
      catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
    }, "Delete");
  };

  if (jobs === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Jobs" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Marketplace Jobs" subtitle={`${jobs.length} total`} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {jobs.length === 0 ? (
          <EmptyState icon="briefcase-outline" title="No jobs" subtitle="Customer-posted jobs will appear here." />
        ) : (
          jobs.map((j) => {
            const sm = jobStatusMeta(j.status);
            const pm = paymentMeta(j.paymentStatus);
            const active = ["accepted", "en_route", "loading", "delivered"].includes(j.status);
            const reactivatable = ["cancelled", "paused", "withdrawn"].includes(j.status) || (j.status === "open" && j.expired);
            return (
              <Card key={j.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{j.jobType}</Text>
                    <Text style={styles.meta}>{j.customerName} · {j.pickupArea} → {j.deliveryArea}</Text>
                  </View>
                  <Text style={styles.amt}>{j.acceptedAmount ? gbp(j.acceptedAmount) : (j.budget || "—")}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6, marginTop: spacing.sm, flexWrap: "wrap" }}>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                  <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                  <Badge label={`${j.bidCount || 0} bids`} color={colors.textSecondary} bg={colors.surfaceSubtle} icon="pricetags" />
                  {j.payoutStatus ? <Badge label={`Payout: ${j.payoutStatus}`} color={colors.accent} bg={colors.accentTint} icon="cash" /> : null}
                  {j.reactivated ? <Badge label="Reactivated" color={colors.success} bg={colors.successTint} icon="refresh" /> : null}
                  {j.status === "open" && j.expired ? <Badge label="Expired" color={colors.error} bg={colors.errorTint} icon="time" /> : null}
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                  {active && <Button small title="Mark completed" icon="checkmark-done" variant="success" onPress={() => complete(j.id)} loading={busy === j.id} />}
                  {reactivatable && <Button small title="Reactivate" icon="refresh-circle" variant="success" onPress={() => setReactivate(j)} testID={`reactivate-${j.id}`} />}
                  <Button small title="Delete" icon="trash" variant="outline" onPress={() => remove(j.id)} loading={busy === j.id} />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
      <ReactivateJobSheet job={reactivate} visible={!!reactivate} onClose={() => setReactivate(null)} onDone={() => { setReactivate(null); load(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  amt: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
});
