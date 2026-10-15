import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { ReactivateJobSheet } from "@/src/components/ReactivateJobSheet";
import { adminDeleteJob, adminListJobs } from "@/src/api/client";
import { gbp, jobStatusMeta, paymentMeta, payoutStatusMeta } from "@/src/utils/format";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Filter = "all" | "open" | "active" | "completed" | "action";
const ACTIVE = ["accepted", "en_route", "loading", "delivered"];
const needsAction = (j: any) => ["awaiting_approval", "due"].includes(j.payoutStatus) || j.refundStatus === "due" || j.dispute?.status === "open" || (j.status === "open" && j.expired);

/** Admin → Jobs. Records with money or work attached are never deleted — they're archived from the job detail screen. */
export default function AdminJobs() {
  const toast = useToast();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [reactivate, setReactivate] = useState<any | null>(null);
  const load = useCallback(() => { adminListJobs().then(setJobs).catch(() => setJobs((j) => j ?? [])); }, []);
  usePolling(load, 15000);

  const remove = (j: any) => {
    confirmAction("Delete job", `Permanently remove "${j.jobType}"? Only unpaid open/cancelled jobs can be deleted.`, async () => {
      setBusy(j.id);
      try { await adminDeleteJob(j.id); toast.show("Job deleted", "success"); load(); }
      catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
    }, "Delete");
  };

  if (jobs === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Jobs" /><Loader /></View>;

  const counts = {
    all: jobs.length,
    open: jobs.filter((j) => j.status === "open").length,
    active: jobs.filter((j) => ACTIVE.includes(j.status)).length,
    completed: jobs.filter((j) => j.status === "completed").length,
    action: jobs.filter(needsAction).length,
  };
  const list = jobs.filter((j) =>
    filter === "all" ? true : filter === "open" ? j.status === "open" : filter === "active" ? ACTIVE.includes(j.status) : filter === "completed" ? j.status === "completed" : needsAction(j));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Jobs" subtitle={`${jobs.length} marketplace job${jobs.length === 1 ? "" : "s"}`} />
      <View style={{ paddingBottom: spacing.sm }}>
        <ChipRow>
          {([["all", "All"], ["action", "Needs action"], ["open", "Open"], ["active", "Active"], ["completed", "Completed"]] as [Filter, string][]).map(([k, label]) => (
            <Chip key={k} label={`${label} (${counts[k]})`} active={filter === k} onPress={() => setFilter(k)} testID={`jobs-filter-${k}`} />
          ))}
        </ChipRow>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {list.length === 0 ? (
          <EmptyState icon="briefcase-outline" title="No jobs here" subtitle={filter === "all" ? "Customer-posted jobs will appear here." : "Nothing matches this filter."} />
        ) : (
          list.map((j) => {
            const sm = jobStatusMeta(j.status);
            const pm = paymentMeta(j.paymentStatus);
            const po = payoutStatusMeta(j.payoutStatus);
            const reactivatable = ["cancelled", "paused", "withdrawn"].includes(j.status) || (j.status === "open" && j.expired);
            const deletable = j.paymentStatus !== "paid" && ["open", "cancelled"].includes(j.status);
            return (
              <Card key={j.id} style={{ marginBottom: spacing.md }} onPress={() => router.push(`/(admin)/job/${j.id}` as any)} testID={`job-${j.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.title} numberOfLines={1}>{j.jobType}</Text>
                    <Text style={styles.meta} numberOfLines={1}>{j.customerName} · {j.pickupArea} → {j.deliveryArea}{j.date ? ` · ${j.date}` : ""}</Text>
                  </View>
                  <Text style={styles.amt}>{j.acceptedAmount ? gbp(j.acceptedAmount) : j.budget ? (/^\d+(\.\d+)?$/.test(String(j.budget)) ? gbp(Number(j.budget)) : j.budget) : "—"}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 6, marginTop: spacing.sm, flexWrap: "wrap" }}>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                  <Badge label={pm.label} color={pm.color} bg={pm.bg} icon={pm.icon} />
                  {j.payoutStatus ? <Badge label={`Payout: ${po.label.toLowerCase()}`} color={po.color} bg={po.bg} icon={po.icon} /> : <Badge label={`${j.bidCount || 0} bids`} color={colors.textSecondary} bg={colors.surfaceSubtle} icon="pricetags" />}
                  {j.dispute?.status === "open" ? <Badge label="Dispute" color={colors.error} bg={colors.errorTint} icon="warning" /> : null}
                  {j.refundStatus === "due" ? <Badge label="Refund due" color={colors.error} bg={colors.errorTint} icon="return-down-back" /> : null}
                  {j.reactivated ? <Badge label="Reactivated" color={colors.success} bg={colors.successTint} icon="refresh" /> : null}
                  {j.status === "open" && j.expired ? <Badge label="Expired" color={colors.error} bg={colors.errorTint} icon="time" /> : null}
                  {j.demo ? <Badge label="Demo" color={colors.textMuted} bg={colors.surfaceSubtle} icon="flask" /> : null}
                </View>
                {(reactivatable || deletable) && (
                  <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                    {reactivatable && <Button small full={false} title="Reactivate" icon="refresh-circle" variant="success" onPress={() => setReactivate(j)} testID={`reactivate-${j.id}`} />}
                    {deletable && <Button small full={false} title="Delete" icon="trash" variant="outline" onPress={() => remove(j)} loading={busy === j.id} testID={`delete-${j.id}`} />}
                  </View>
                )}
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
