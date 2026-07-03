import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { availableJobs } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverJobs() {
  const { profile } = useAuth();
  const [jobs, setJobs] = useState<any[] | null>(null);
  const [error, setError] = useState<string>("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    availableJobs()
      .then((d) => { setJobs(d); setError(""); })
      .catch((e) => { setError(e.message || "Could not load jobs"); setJobs([]); });
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const verified = profile?.status === "verified";

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Available Jobs" subtitle={`${profile?.badge || ""} driver`} variant="driver" />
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
  pendTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.text },
  pendText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19, marginBottom: spacing.sm },
  title: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  route: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  desc: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.sm },
  footer: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.md, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  budget: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent },
});
