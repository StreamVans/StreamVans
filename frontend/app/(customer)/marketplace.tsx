import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { BookingCard } from "@/src/components/BookingCard";
import { Button, Card, EmptyState, Loader } from "@/src/components/ui";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function Marketplace() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const rows = await api("/bookings");
      setData((rows || []).filter((b: any) => b.type === "marketplace"));
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Job Marketplace"
        subtitle="Post a job, compare driver bids"
        right={
          <Button title="Post" icon="add" small full={false} onPress={() => router.push("/(customer)/new-booking?mode=job" as any)} testID="post-job-header" />
        }
      />

      {loading ? (
        <Loader label="Loading your jobs…" />
      ) : (
        <FlatList
          data={data}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
          ListHeaderComponent={
            <Card style={{ marginBottom: spacing.lg, backgroundColor: colors.brandDark }}>
              <Text style={styles.heroTitle}>How the marketplace works</Text>
              {[
                "Post your job — free, details stay private",
                "Verified drivers submit competitive bids",
                "Compare bids and pick your driver",
                `Pay ${COMPANY.depositPct} deposit — contact details unlock`,
                `StreamVans takes just ${COMPANY.commissionPct} commission`,
              ].map((t, i) => (
                <View key={i} style={styles.heroRow}>
                  <View style={styles.heroNum}><Text style={styles.heroNumText}>{i + 1}</Text></View>
                  <Text style={styles.heroText}>{t}</Text>
                </View>
              ))}
              <View style={{ marginTop: spacing.md }}>
                <Button title="Post a Job" icon="megaphone" variant="driver" onPress={() => router.push("/(customer)/new-booking?mode=job" as any)} testID="post-job-cta" />
              </View>
            </Card>
          }
          renderItem={({ item }) => (
            <BookingCard booking={item} party="customer" onPress={() => router.push(`/(customer)/booking/${item.id}` as any)} />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="megaphone-outline"
              title="No posted jobs yet"
              subtitle="Post a transport job and let verified StreamVans drivers bid for it."
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heroTitle: { fontFamily: fonts.heading, fontSize: fontSize.lg, color: "#fff", marginBottom: spacing.md },
  heroRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 5 },
  heroNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.18)", alignItems: "center", justifyContent: "center" },
  heroNumText: { fontFamily: fonts.semibold, fontSize: 12, color: "#fff" },
  heroText: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: "rgba(255,255,255,0.92)" },
});
