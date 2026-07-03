import React, { useCallback, useState } from "react";
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader, Stars } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { adminListDrivers, adminSetDriverStatus, adminSetFeatured } from "@/src/api/client";
import { driverStatusMeta, gbp } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function AdminDrivers() {
  const toast = useToast();
  const [drivers, setDrivers] = useState<any[] | null>(null);
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => { adminListDrivers().then(setDrivers).catch(() => setDrivers([])); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setStatus = async (id: string, status: string) => {
    setBusy(id);
    try { await adminSetDriverStatus(id, status); toast.show(`Driver ${status}`, "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };
  const toggleFeatured = async (d: any) => {
    setBusy(d.id);
    try { await adminSetFeatured(d.id, !d.featured); toast.show(d.featured ? "Unfeatured" : "Featured", "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  if (drivers === null) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Drivers" /><Loader /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Drivers" subtitle={`${drivers.length} registered`} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        {drivers.length === 0 ? (
          <EmptyState icon="people-outline" title="No drivers yet" subtitle="Drivers who register will appear here for verification." />
        ) : (
          drivers.map((d) => {
            const sm = driverStatusMeta(d.status);
            return (
              <Card key={d.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{d.name} {d.featured ? "⭐" : ""}</Text>
                    <Text style={styles.meta}>{d.vehicleType || "—"} · {d.vehicleReg || ""}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                      <Stars rating={d.rating || 0} />
                      <Text style={styles.meta}>{d.rating || 0} ({d.reviewCount || 0}) · {d.completedJobs || 0} jobs · {gbp(d.totalEarnings)}</Text>
                    </View>
                  </View>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                </View>
                <View style={styles.docsRow}>
                  <Ionicons name="document-attach" size={13} color={colors.textMuted} />
                  <Text style={styles.docsText}>{(d.documents || []).length} document(s)</Text>
                  <Ionicons name="mail" size={13} color={colors.textMuted} style={{ marginLeft: spacing.md }} />
                  <Text style={styles.docsText} numberOfLines={1}>{d.email}</Text>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md, flexWrap: "wrap" }}>
                  {d.status !== "verified" && <Button small title="Verify" icon="shield-checkmark" variant="success" onPress={() => setStatus(d.id, "verified")} loading={busy === d.id} />}
                  {d.status === "pending" && <Button small title="Reject" icon="close" variant="outline" onPress={() => setStatus(d.id, "rejected")} loading={busy === d.id} />}
                  {d.status === "verified" && <Button small title="Suspend" icon="pause" variant="outline" onPress={() => setStatus(d.id, "suspended")} loading={busy === d.id} />}
                  {d.status === "verified" && <Button small title={d.featured ? "Unfeature" : "Feature"} icon="star" variant="ghost" onPress={() => toggleFeatured(d)} loading={busy === d.id} />}
                  <Button small title="" icon="call" variant="ghost" onPress={() => Linking.openURL(`tel:${d.phone}`)} />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  docsRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: spacing.sm },
  docsText: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted },
});
