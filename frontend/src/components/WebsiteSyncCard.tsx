import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Badge, Button, Card } from "@/src/components/ui";
import { adminWebsiteSyncRun } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

export type WebsiteSyncStatus = {
  websiteUrl: string;
  intervalSec: number;
  lastSyncAt: string | null;
  lastAttemptAt: string | null;
  status: "never" | "ok" | "error";
  error: string | null;
  lastChanges: string[];
  lastChangedAt: string | null;
  pricingSource: "website" | "built-in";
  packageCount: number;
  timeSlotCount: number;
  resourceCount: number;
  unreadPriceAlerts?: number;
  content?: { status: string; syncedAt: string | null; serviceCount: number; faqCount: number; areaCount: number; hiddenSections: string[] };
};

function ago(iso: string | null): string {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function WebsiteSyncCard({ sync, onSynced }: { sync: WebsiteSyncStatus | null; onSynced: (s: WebsiteSyncStatus) => void }) {
  const [busy, setBusy] = useState(false);
  const ok = sync?.status === "ok";
  const err = sync?.status === "error";
  const host = (sync?.websiteUrl || "").replace(/^https?:\/\//, "");

  const syncNow = async () => {
    setBusy(true);
    try {
      onSynced(await adminWebsiteSyncRun());
    } catch {
      /* status stays as-is; the panel shows the last known state */
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={styles.head}>
        <Badge
          label={!sync ? "CHECKING…" : ok ? "IN SYNC" : err ? "WEBSITE UNREACHABLE" : "NOT SYNCED YET"}
          color={ok ? colors.success : err ? colors.error : colors.warning}
          bg={ok ? colors.successTint : err ? colors.errorTint : colors.warningTint}
          icon={ok ? "sync" : "cloud-offline"}
        />
        {host ? <Text style={styles.host}>{host}</Text> : null}
      </View>
      <Row label="Last synced" value={sync ? ago(sync.lastSyncAt) : "…"} />
      <Row label="Auto-sync" value={sync ? `every ${Math.round(sync.intervalSec / 60)} min` : "…"} />
      <Row label="Prices & packages" value={sync ? `${sync.packageCount} · from ${sync.pricingSource}` : "…"} />
      <Row label="Vehicles · time slots" value={sync ? `${sync.resourceCount} · ${sync.timeSlotCount}` : "…"} />
      <Row label="Services · FAQs · areas" value={sync?.content ? `${sync.content.serviceCount} · ${sync.content.faqCount} · ${sync.content.areaCount}` : "…"} last />
      {err && sync?.error ? <Text style={styles.error}>{sync.error}</Text> : null}
      {sync?.lastChanges?.length ? (
        <View style={styles.changes}>
          <Text style={styles.changesTitle}>Last update from website ({ago(sync.lastChangedAt)})</Text>
          {sync.lastChanges.slice(0, 5).map((c) => (
            <Text key={c} style={styles.change} numberOfLines={2}>• {c}</Text>
          ))}
          {sync.lastChanges.length > 5 ? <Text style={styles.change}>…and {sync.lastChanges.length - 5} more</Text> : null}
        </View>
      ) : null}
      <Text style={styles.note}>
        Services, FAQs, areas, packages, prices, vehicles and time slots are pulled from the live website automatically, so the app always shows what streamvans.com shows. Sample/demo data is only visible to the review and demo logins — real users never see it.
      </Text>
      <Button title="Sync now" icon="refresh" variant="secondary" small full={false} loading={busy} onPress={syncNow} style={{ marginTop: spacing.md }} testID="website-sync-now" />
    </Card>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm },
  host: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  row: { flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  rowLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },
  rowValue: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  error: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: spacing.sm },
  changes: { marginTop: spacing.md, padding: spacing.md, backgroundColor: colors.brandTint, borderRadius: 10 },
  changesTitle: { fontFamily: fonts.semibold, fontSize: 12, color: colors.brand, marginBottom: 4 },
  change: { fontFamily: fonts.regular, fontSize: 12, color: colors.text, lineHeight: 17 },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 17 },
});
