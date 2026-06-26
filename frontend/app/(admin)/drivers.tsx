import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Sheet } from "@/src/components/Sheet";
import { Avatar, Badge, Button, Card, Chip, ChipRow, EmptyState, Loader, Stars } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { DOC_TYPES, VEHICLES } from "@/src/constants/company";
import { docStatusMeta } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const FILTERS = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

export default function AdminDrivers() {
  const toast = useToast();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("pending");
  const [sel, setSel] = useState<any>(null);
  const [docState, setDocState] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData((await api("/admin/drivers")) || []);
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openDriver = (d: any) => {
    setSel(d);
    const st: Record<string, string> = {};
    DOC_TYPES.forEach((dt) => { st[dt.key] = d.documents?.[dt.key]?.status || "missing"; });
    setDocState(st);
  };

  const verify = async (decision: string) => {
    setBusy(true);
    try {
      await api(`/admin/drivers/${sel.user_id}/verify`, { method: "POST", body: { decision, documents: docState } });
      toast.show(decision === "approved" ? "Driver approved" : "Driver rejected", "success");
      setSel(null);
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const filtered = data.filter((d) => (filter === "all" ? true : d.status === filter));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Drivers" subtitle={`${data.length} registered`} />
      <View style={{ paddingVertical: spacing.md }}>
        <ChipRow>
          {FILTERS.map((f) => <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} testID={`dfilter-${f.key}`} />)}
        </ChipRow>
      </View>

      {loading ? (
        <Loader />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.user_id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          renderItem={({ item }) => {
            const meta = docStatusMeta(item.status);
            const uploaded = DOC_TYPES.filter((d) => item.documents?.[d.key]).length;
            return (
              <Card flat style={{ marginBottom: spacing.md }} onPress={() => openDriver(item)} testID={`driver-${item.user_id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                  <Avatar name={item.name} size={44} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{item.name}</Text>
                    <Text style={styles.sub}>{VEHICLES.find((v) => v.key === item.vehicle_type)?.label || "—"} · {uploaded}/{DOC_TYPES.length} docs</Text>
                  </View>
                  <Badge label={meta.label} color={meta.color} bg={meta.bg} icon={meta.icon} />
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No drivers" subtitle="Driver applications appear here." />}
        />
      )}

      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel?.name}>
        {sel && (
          <>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md }}>
              <Stars rating={sel.rating} />
              <Text style={styles.sub}>{sel.completed_jobs || 0} jobs · DVLA: {sel.dvla_code || "—"}</Text>
            </View>
            <Text style={styles.sub}>{sel.email} · {sel.phone || "—"}</Text>
            <Text style={styles.sub}>Areas: {(sel.availability?.areas || []).join(", ") || "—"}</Text>

            <Text style={styles.section}>Documents — tap to set status</Text>
            {DOC_TYPES.map((d) => {
              const cur = docState[d.key] || "missing";
              return (
                <View key={d.key} style={styles.docRow}>
                  <Ionicons name={d.icon as any} size={18} color={colors.brand} style={{ width: 24 }} />
                  <Text style={styles.docLabel}>{d.label}</Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    <DocBtn active={cur === "approved"} color={colors.success} icon="checkmark" onPress={() => setDocState((s) => ({ ...s, [d.key]: "approved" }))} testID={`doc-approve-${d.key}`} />
                    <DocBtn active={cur === "rejected"} color={colors.error} icon="close" onPress={() => setDocState((s) => ({ ...s, [d.key]: "rejected" }))} testID={`doc-reject-${d.key}`} />
                  </View>
                </View>
              );
            })}

            <View style={styles.actions}>
              <View style={{ flex: 1 }}><Button title="Reject" icon="close-circle" variant="danger" loading={busy} onPress={() => verify("rejected")} testID="reject-driver" /></View>
              <View style={{ flex: 1 }}><Button title="Approve" icon="checkmark-circle" variant="success" loading={busy} onPress={() => verify("approved")} testID="approve-driver" /></View>
            </View>
          </>
        )}
      </Sheet>
    </View>
  );
}

function DocBtn({ active, color, icon, onPress, testID }: any) {
  return (
    <Button title="" icon={icon} small full={false} onPress={onPress} testID={testID} style={{ paddingHorizontal: 12, backgroundColor: active ? color : colors.surfaceSubtle, borderColor: active ? color : colors.border }} />
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  section: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  docRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  docLabel: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
});
