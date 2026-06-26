import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Sheet } from "@/src/components/Sheet";
import { Badge, Button, Card, Chip, ChipRow, EmptyState, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { gbp, serviceLabel, statusMeta, vehicleLabel, formatDateShort } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "unassigned", label: "Needs driver" },
  { key: "open", label: "Open bids" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
];

export default function AdminBookings() {
  const toast = useToast();
  const [data, setData] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [sel, setSel] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [bk, dr] = await Promise.all([api("/admin/bookings"), api("/admin/drivers")]);
      setData(bk || []);
      setDrivers((dr || []).filter((d: any) => d.status === "approved"));
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const refreshSel = (id: string, rows: any[]) => setSel(rows.find((r) => r.id === id) || null);

  const assign = async (driverId: string) => {
    setBusy(true);
    try {
      await api(`/admin/bookings/${sel.id}/assign`, { method: "POST", body: { driver_id: driverId } });
      toast.show("Driver assigned", "success");
      const rows = await api("/admin/bookings");
      setData(rows);
      refreshSel(sel.id, rows);
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: string) => {
    setBusy(true);
    try {
      await api(`/admin/bookings/${sel.id}/status`, { method: "POST", body: { status } });
      toast.show(`Marked ${statusMeta(status).label}`, "success");
      const rows = await api("/admin/bookings");
      setData(rows);
      refreshSel(sel.id, rows);
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  const filtered = data.filter((b) => {
    if (filter === "all") return true;
    if (filter === "unassigned") return !b.driver_id && b.status !== "cancelled" && b.status !== "completed";
    if (filter === "open") return b.status === "open";
    if (filter === "active") return ["assigned", "en_route"].includes(b.status);
    return b.status === "completed";
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Bookings" subtitle={`${data.length} total`} />
      <View style={{ paddingVertical: spacing.md }}>
        <ChipRow>
          {FILTERS.map((f) => <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} testID={`bfilter-${f.key}`} />)}
        </ChipRow>
      </View>

      {loading ? (
        <Loader />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          renderItem={({ item }) => {
            const sm = statusMeta(item.status);
            return (
              <Card flat style={{ marginBottom: spacing.md }} onPress={() => setSel(item)} testID={`admin-booking-${item.id}`}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{serviceLabel(item.service)}</Text>
                    <Text style={styles.sub}>{item.reference} · {item.customer_name}</Text>
                  </View>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                </View>
                <Text style={styles.route}>{item.pickup_postcode} → {item.dropoff_postcode} · {formatDateShort(item.date)} · {gbp(item.quote_amount)}</Text>
                <Text style={styles.driver}>{item.driver_name ? `Driver: ${item.driver_name}` : "No driver assigned"} · {item.deposit_paid ? "Deposit paid" : "Deposit unpaid"}</Text>
              </Card>
            );
          }}
          ListEmptyComponent={<EmptyState icon="cube-outline" title="No bookings" subtitle="Bookings will appear here." />}
        />
      )}

      <Sheet visible={!!sel} onClose={() => setSel(null)} title={sel ? `${sel.reference}` : ""}>
        {sel && (
          <>
            <Text style={styles.dHead}>{serviceLabel(sel.service)} · {gbp(sel.quote_amount)}</Text>
            <Text style={styles.dMeta}>{sel.customer_name} · {sel.customer_phone || "—"}</Text>
            <Text style={styles.dMeta}>{sel.pickup} ({sel.pickup_postcode})</Text>
            <Text style={styles.dMeta}>→ {sel.dropoff} ({sel.dropoff_postcode})</Text>
            <Text style={styles.dMeta}>{formatDateShort(sel.date)} · {sel.time_slot} · {vehicleLabel(sel.vehicle_type)}</Text>
            <View style={{ marginTop: spacing.sm }}>
              <Badge label={statusMeta(sel.status).label} color={statusMeta(sel.status).color} bg={statusMeta(sel.status).bg} icon={statusMeta(sel.status).icon} />
            </View>

            <Text style={styles.section}>Assign driver</Text>
            <View style={styles.wrap}>
              {drivers.length === 0 ? (
                <Text style={styles.dMeta}>No approved drivers yet.</Text>
              ) : (
                drivers.map((dr) => (
                  <Chip key={dr.user_id} label={`${dr.name} (★${dr.rating || 0})`} active={sel.driver_id === dr.user_id} onPress={() => assign(dr.user_id)} testID={`assign-${dr.user_id}`} />
                ))
              )}
            </View>

            <Text style={styles.section}>Update status</Text>
            <View style={styles.statusRow}>
              <Button title="En route" small full={false} variant="ghost" onPress={() => setStatus("en_route")} testID="status-enroute" />
              <Button title="Completed" small full={false} variant="ghost" onPress={() => setStatus("completed")} testID="status-completed" />
              <Button title="Cancel" small full={false} variant="ghost" onPress={() => setStatus("cancelled")} testID="status-cancelled" />
            </View>
            {busy && <Text style={styles.dMeta}>Updating…</Text>}
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  route: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: spacing.sm },
  driver: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand, marginTop: 4 },
  dHead: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  dMeta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  section: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  statusRow: { flexDirection: "row", gap: spacing.sm },
});
