import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, ListRow, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { adminAlertRead, adminAlerts } from "@/src/api/client";
import { courierResolveIncident } from "@/src/api/courier";
import { PriceAlertSettingsCard } from "@/src/components/PriceAlertSettingsCard";
import { fmtDate, fmtDateTime, statusMeta } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Admin → Alerts: everything that needs a human — price changes, incidents, late/uncovered routes, verifications, disputes. */
export default function AdminAlerts() {
  const toast = useToast();
  const [a, setA] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState("");
  const load = useCallback(() => { adminAlerts().then(setA).catch(() => setA(null)); }, []);
  usePolling(load, 20000);

  const ack = async (id: string) => {
    setBusy(id);
    try { await adminAlertRead(id); load(); } catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const resolve = async (id: string) => {
    setBusy(id);
    try { await courierResolveIncident(id, "Resolved by staff via app"); toast.show("Incident resolved", "success"); load(); } catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  if (!a) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Alerts" /><Loader /></View>;
  const stored = (a.stored || []).filter((x: any) => !x.read);
  const nothing = a.total === 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Alerts" subtitle={nothing ? "All clear" : `${a.total} item${a.total === 1 ? "" : "s"} need attention`} right={stored.length ? <Pressable onPress={() => ack("all")} hitSlop={8} testID="alerts-read-all"><Text style={styles.headerLink}>Mark read</Text></Pressable> : undefined} />
      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
        bottomOffset={24}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {nothing ? <EmptyState icon="checkmark-done-circle-outline" title="Nothing needs attention" subtitle="Price changes from the website, parcel incidents, late routes, pending drivers and disputes will show up here." /> : null}

        {stored.length > 0 ? (
          <>
            <Text style={styles.section}>Website price & slot changes</Text>
            {stored.map((x: any) => (
              <Card key={x.id} style={{ marginBottom: spacing.sm }} testID={`alert-${x.id}`}>
                <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                  <View style={[styles.icon, { backgroundColor: colors.warningTint }]}><Ionicons name="pricetag" size={18} color={colors.warning} /></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{x.title}</Text>
                    <Text style={styles.sub}>{fmtDateTime(x.at)}</Text>
                    {(x.items || []).slice(0, 8).map((it: string, i: number) => <Text key={i} style={styles.item}>• {it}</Text>)}
                    {(x.items || []).length > 8 ? <Text style={styles.sub}>+{x.items.length - 8} more</Text> : null}
                  </View>
                </View>
                <Button small title="Got it" icon="checkmark" variant="outline" onPress={() => ack(x.id)} loading={busy === x.id} style={{ marginTop: spacing.sm }} testID={`ack-${x.id}`} />
              </Card>
            ))}
          </>
        ) : null}

        {a.uncoveredRounds?.length || a.lateRounds?.length ? (
          <>
            <Text style={styles.section}>Routes</Text>
            <Card style={{ marginBottom: spacing.md }}>
              {a.uncoveredRounds.map((r: any) => (
                <ListRow key={r.id} icon="person-add" iconColor={colors.error} iconBg={colors.errorTint} title={`${r.partnerRouteId} needs a driver today`} subtitle={`${r.areaCode} · ${fmtDate(r.deliveryDate)}`} onPress={() => router.push(`/(admin)/courier/round/${r.id}` as any)} testID={`alert-uncovered-${r.id}`} />
              ))}
              {a.lateRounds.map((r: any) => (
                <ListRow key={r.id} icon="time" iconColor={colors.error} iconBg={colors.errorTint} title={`${r.partnerRouteId} is overdue`} subtitle={`Planned ${fmtDate(r.deliveryDate)} · ${r.driverName || "no driver"} · still ${String(r.dispatchStage).replace(/_/g, " ")}`} onPress={() => router.push(`/(admin)/courier/round/${r.id}` as any)} testID={`alert-late-${r.id}`} />
              ))}
            </Card>
          </>
        ) : null}

        {a.incidents?.length ? (
          <>
            <Text style={styles.section}>Open incidents</Text>
            {a.incidents.map((inc: any) => (
              <Card key={inc.id} style={{ marginBottom: spacing.sm }} testID={`incident-${inc.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Badge label={inc.type} color={colors.error} bg={colors.errorTint} icon="warning" />
                  <Pressable onPress={() => router.push(`/(admin)/courier/parcel/${inc.parcelId}` as any)}><Text style={styles.link}>{inc.barcode}</Text></Pressable>
                  <Text style={styles.sub}>{fmtDateTime(inc.at)}</Text>
                </View>
                {inc.note ? <Text style={styles.item}>{inc.note}</Text> : null}
                <Button small title="Mark resolved" icon="checkmark-done" variant="outline" onPress={() => resolve(inc.id)} loading={busy === inc.id} style={{ marginTop: spacing.sm }} testID={`resolve-${inc.id}`} />
              </Card>
            ))}
          </>
        ) : null}

        {a.parcelExceptions?.length ? (
          <>
            <Text style={styles.section}>Failed / damaged / unexpected parcels ({a.parcelExceptions.length})</Text>
            <Card style={{ marginBottom: spacing.md }}>
              {a.parcelExceptions.slice(0, 12).map((p: any) => {
                const m = statusMeta(p.status);
                return <ListRow key={p.id} icon={m.icon} iconColor={m.color} iconBg={m.bg} title={`${p.barcode} · ${m.label}`} subtitle={`${p.recipient || ""} ${p.postcode || ""}${p.unexpected ? " · not on manifest" : ""}`} onPress={() => router.push(`/(admin)/courier/parcel/${p.id}` as any)} testID={`alert-parcel-${p.id}`} />;
              })}
              {a.parcelExceptions.length > 12 ? <Button small title="See all in Parcels → Issues" variant="ghost" onPress={() => router.push("/(admin)/parcels")} /> : null}
            </Card>
          </>
        ) : null}

        {a.pendingDrivers?.length ? (
          <>
            <Text style={styles.section}>Driver verification ({a.pendingDrivers.length})</Text>
            <Card style={{ marginBottom: spacing.md }}>
              {a.pendingDrivers.map((d: any) => (
                <ListRow key={d.id} icon="hourglass" title={d.name || d.email} subtitle={`Applied ${d.createdAt ? fmtDate(d.createdAt) : "recently"} · tap to review documents`} onPress={() => router.push("/(admin)/drivers")} testID={`alert-driver-${d.id}`} />
              ))}
            </Card>
          </>
        ) : null}

        {a.openDisputes?.length || a.payoutsDue || a.refundsDue ? (
          <>
            <Text style={styles.section}>Finance</Text>
            <Card style={{ marginBottom: spacing.md }}>
              {a.openDisputes.map((j: any) => (
                <ListRow key={j.id} icon="warning" iconColor={colors.error} iconBg={colors.errorTint} title={`Dispute · ${j.jobType}`} subtitle={`${j.customerName || "Customer"}: “${j.dispute?.reason || j.dispute?.details || ""}”`} onPress={() => router.push("/(admin)/finance")} testID={`alert-dispute-${j.id}`} />
              ))}
              {a.payoutsDue ? <ListRow icon="cash" iconColor={colors.warning} iconBg={colors.warningTint} title={`${a.payoutsDue} driver payout${a.payoutsDue === 1 ? "" : "s"} due`} subtitle="Release from Finance" onPress={() => router.push("/(admin)/finance")} /> : null}
              {a.refundsDue ? <ListRow icon="return-down-back" iconColor={colors.error} iconBg={colors.errorTint} title={`${a.refundsDue} refund${a.refundsDue === 1 ? "" : "s"} due`} subtitle="Process from Finance" onPress={() => router.push("/(admin)/finance")} /> : null}
            </Card>
          </>
        ) : null}

        <Text style={styles.section}>Website sync</Text>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Badge label={a.websiteSync?.status === "ok" ? "In sync" : a.websiteSync?.status === "error" ? "Unreachable" : "Pending"} color={a.websiteSync?.status === "ok" ? colors.success : colors.warning} bg={a.websiteSync?.status === "ok" ? colors.successTint : colors.warningTint} icon="sync" />
            <Text style={styles.sub}>{a.websiteSync?.lastSyncAt ? `Checked ${fmtDateTime(a.websiteSync.lastSyncAt)}` : "Not synced yet"}</Text>
          </View>
          <Text style={styles.sub}>{a.websiteSync?.lastChangedAt ? `Last price/slot change ${fmtDateTime(a.websiteSync.lastChangedAt)}` : "No price changes recorded since the app started syncing."}</Text>
        </Card>

        <Text style={styles.section}>Alert delivery</Text>
        <PriceAlertSettingsCard />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  headerLink: { fontFamily: fonts.semibold, fontSize: 13, color: "#FFFFFF" },
  section: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, marginVertical: spacing.sm },
  icon: { width: 36, height: 36, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  title: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  item: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: 4 },
  link: { fontFamily: fonts.heading, fontSize: 13, color: colors.brand },
});
