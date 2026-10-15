import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, EmptyState, Loader, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { ReceiptRow } from "@/src/components/depot/ReceiptRow";
import { depotReceived } from "@/src/api/depot";
import { isNetworkError, QueuedReceipt, readReceiptQueue, syncReceiptQueue } from "@/src/utils/offlineReceipts";
import { fmtDate, fmtTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Filter = "all" | "me" | "exceptions";

/** Parcel Receiving Staff → Received Today: this depot's receiving records for the depot-local day. */
export default function DepotReceived() {
  const toast = useToast();
  const [day, setDay] = useState<any | null>(null);
  const [offline, setOffline] = useState(false);
  const [queue, setQueue] = useState<QueuedReceipt[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [syncing, setSyncing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    depotReceived().then((d) => { setDay(d); setOffline(false); }).catch((e) => { if (isNetworkError(e)) setOffline(true); setDay((d: any) => d ?? { items: [], receivedByMe: 0, depotTotal: 0 }); });
    readReceiptQueue().then(setQueue).catch(() => {});
  }, []);
  usePolling(load, 20000);

  const sync = async () => {
    setSyncing(true);
    try {
      const r = await syncReceiptQueue();
      toast.show(r.synced ? `${r.synced} scan${r.synced === 1 ? "" : "s"} confirmed` : "Still offline — will retry", r.synced ? "success" : "error");
      load();
    } catch (e: any) { toast.show(e.message || "Sync failed", "error"); }
    finally { setSyncing(false); }
  };

  if (!day) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Received today" /><Loader /></View>;

  const items: any[] = (day.items || []).filter((r: any) => filter === "all" ? true : filter === "me" ? r.byMe && ["received", "sorted"].includes(r.status) : r.status === "exception" || r.exception);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Received today" subtitle={`${day.depot?.name || "Depot"} · ${day.date ? fmtDate(day.date) : ""}`} testID="received-header" />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xxxl, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {offline ? <View style={styles.offline} testID="received-offline"><Ionicons name="cloud-offline-outline" size={18} color={colors.warning} /><Text style={styles.offlineText}>Offline — showing the last records we fetched.</Text></View> : null}

        <View style={styles.kpis}>
          <View style={[styles.kpi, { borderColor: colors.brand }]} testID="received-kpi-me">
            <Text style={styles.kpiLabel}>Received by me</Text>
            <Text style={[styles.kpiValue, { color: colors.brand }]}>{day.receivedByMe}</Text>
            <Text style={styles.kpiHint}>{day.sortedByMe ?? 0} sorted by me</Text>
          </View>
          <View style={styles.kpi} testID="received-kpi-depot">
            <Text style={styles.kpiLabel}>Depot total</Text>
            <Text style={styles.kpiValue}>{day.depotTotal}</Text>
            <Text style={styles.kpiHint}>{day.sortedTotal ?? 0} sorted · all staff at {day.depot?.name || "this depot"}</Text>
          </View>
        </View>

        {queue.length > 0 ? (
          <Card style={{ borderWidth: 1, borderColor: colors.warning }} testID="received-queued">
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs }}>
              <Ionicons name="cloud-upload-outline" size={20} color={colors.warning} />
              <Text style={styles.queuedTitle}>Queued on this device · {queue.length}</Text>
            </View>
            <Text style={styles.queuedSub}>Not yet confirmed by the server and not counted above. Syncing never records a parcel twice.</Text>
            {queue.map((q, i) => (
              <View key={q.clientRef} style={[styles.qrow, i === queue.length - 1 && { borderBottomWidth: 0 }]} testID={`queued-${q.barcode}`}>
                <Text style={styles.qcode}>{q.barcode}</Text>
                {q.action === "sort" ? <Text style={styles.qexc}>sort</Text> : null}
                {q.exception ? <Text style={styles.qexc}>⚠ {q.exception.type.replace("_", " ")}</Text> : null}
                <Text style={styles.qtime}>{fmtTime(new Date(q.at).toISOString())}</Text>
              </View>
            ))}
            <Button title={syncing ? "Syncing…" : "Sync now"} icon="sync" variant="primary" onPress={sync} loading={syncing} style={{ marginTop: spacing.sm }} testID="received-sync" />
          </Card>
        ) : null}

        <Segmented<Filter> options={[{ key: "all", label: `All (${day.items.length})` }, { key: "me", label: `By me (${day.receivedByMe})` }, { key: "exceptions", label: `Exceptions (${day.exceptions ?? 0})` }]} value={filter} onChange={setFilter} testID="received-filter" />

        <Card testID="received-list">
          {items.length === 0 ? (
            <EmptyState icon="checkmark-done-outline" title={filter === "all" ? "No parcels received yet today" : filter === "me" ? "You haven't received any parcels yet today" : "No exceptions today"} subtitle="Server-confirmed receipts at your depot appear here with their time, status and sorting bay." />
          ) : items.map((r, i) => <ReceiptRow key={r.id} receipt={r} last={i === items.length - 1} testID={`received-${r.id}`} />)}
        </Card>
        <Text style={styles.footnote}>Daily totals use {day.depot?.name || "the depot"}&rsquo;s local date. Corrections to confirmed receipts are made by a supervisor and keep a full history.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  offline: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, borderRadius: radius.md, padding: spacing.md },
  offlineText: { flex: 1, fontFamily: fonts.medium, fontSize: 12, color: colors.text },
  kpis: { flexDirection: "row", gap: spacing.md },
  kpi: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  kpiLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  kpiValue: { fontFamily: fonts.display, fontSize: 30, color: colors.brandDark, marginTop: 2 },
  kpiHint: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  queuedTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  queuedSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, lineHeight: 17, marginBottom: spacing.xs },
  qrow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, minHeight: 40 },
  qcode: { fontFamily: fonts.heading, fontSize: 14, color: colors.text, flex: 1, letterSpacing: 0.4 },
  qexc: { fontFamily: fonts.medium, fontSize: 12, color: colors.warning },
  qtime: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted },
  footnote: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: "center", lineHeight: 17 },
});
