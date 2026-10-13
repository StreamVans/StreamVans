import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { router } from "expo-router";
import { usePolling } from "@/src/hooks/use-polling";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { NotificationBell } from "@/src/components/NotificationBell";
import { useAuth } from "@/src/context/AuthContext";
import { availableJobs, setDriverAvailability } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverJobs() {
  const { profile, refreshDriver } = useAuth();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [error, setError] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);
  const [online, setOnline] = useState<boolean>(profile?.online !== false);

  const load = useCallback(() => {
    availableJobs()
      .then((d) => { setJobs(d); setError(""); })
      .catch((e) => { setError(e.message || "Could not load jobs"); setJobs([]); });
  }, []);
  usePolling(load, 12000);

  const toggleOnline = async (v: boolean) => {
    setOnline(v);
    try { await setDriverAvailability(v); refreshDriver(); } catch { setOnline(!v); }
  };

  const verified = profile?.status === "verified";

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Available Jobs" subtitle={`${profile?.badge || ""} driver`} variant="driver"
        right={<NotificationBell href="/(driver)/notifications" light />} />
      {verified && (
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
          <Card flat>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={[styles.statusDot, { backgroundColor: online ? colors.success : colors.textMuted }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.onlineTitle}>{online ? "You're online" : "You're offline"}</Text>
                <Text style={styles.onlineSub}>{online ? "Receiving new jobs & customer messages" : "Jobs feed paused until you go online"}</Text>
              </View>
              <Switch value={online} onValueChange={toggleOnline} trackColor={{ true: colors.success }} testID="availability-toggle" />
            </View>
          </Card>
        </View>
      )}
      {!verified ? (
        <View style={{ padding: spacing.lg }}>
          <Card>
            <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md }}>
              <Ionicons name="time" size={40} color={colors.warning} />
              <Text style={styles.pendTitle}>Verification pending</Text>
              <Text style={styles.pendText}>Your account is under review. Upload your documents in Account so staff can verify you and unlock bidding.</Text>
              <Button title="Go to Account" variant="driver" icon="person" onPress={() => router.push("/(driver)/account")} />
            </View>
          </Card>
        </View>
      ) : jobs === null ? (
        <Loader />
      ) : !online ? (
        <View style={{ padding: spacing.lg }}>
          <EmptyState icon="moon-outline" title="You're offline" subtitle="Flip the switch above to go online and see open jobs you can bid on." />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
        >
          {jobs.length === 0 ? (
            <EmptyState icon="briefcase-outline" title="No open jobs right now" subtitle="Pull to refresh — new jobs appear here as customers post them." />
          ) : (
            jobs.map((j) => (
              <Card key={j.id} style={{ marginBottom: spacing.md }} onPress={() => router.push(`/(driver)/job/${j.id}`)} testID={`job-${j.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title}>{j.jobType}</Text>
                    <Text style={styles.route}><Ionicons name="location" size={12} color={colors.brand} /> {j.pickupArea} → {j.deliveryArea}</Text>
                  </View>
                  {j.reactivated ? <Badge label="Reactivated" color={colors.success} bg={colors.successTint} icon="refresh" /> : null}
                  {j.myBid ? <Badge label={`Your bid £${j.myBid.amount}`} color={colors.accent} bg={colors.accentTint} icon="pricetag" /> : null}
                </View>
                {j.itemDescription ? <Text style={styles.desc} numberOfLines={2}>{j.itemDescription}</Text> : null}
                <View style={styles.footer}>
                  <Text style={styles.meta}><Ionicons name="calendar" size={12} color={colors.textMuted} /> {j.date || "Flexible"} · {j.timePreference || ""}</Text>
                  {j.budget ? <Text style={styles.budget}>Budget {j.budget}</Text> : null}
                </View>
              </Card>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  onlineTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  onlineSub: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  pendTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  pendText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19, marginBottom: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  route: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  budget: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent },
});
