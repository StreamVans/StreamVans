import { useCallback, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import { ScreenHeader } from "@/src/components/Header";
import { BookingCard } from "@/src/components/BookingCard";
import { Chip, ChipRow, EmptyState, Loader } from "@/src/components/ui";
import { api } from "@/src/api/client";
import { colors, spacing } from "@/src/theme/theme";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
];
const ACTIVE = ["quoted", "open", "deposit_paid", "assigned", "en_route", "pending"];

export default function Bookings() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");

  const load = useCallback(async () => {
    try {
      const rows = await api("/bookings");
      setData(rows || []);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = data.filter((b) => {
    if (filter === "all") return true;
    if (filter === "active") return ACTIVE.includes(b.status);
    return b.status === "completed";
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="My Bookings" subtitle={`${data.length} total`} />
      <View style={{ paddingVertical: spacing.md }}>
        <ChipRow>
          {FILTERS.map((f) => (
            <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} testID={`filter-${f.key}`} />
          ))}
        </ChipRow>
      </View>

      {loading ? (
        <Loader label="Loading your bookings…" />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl, paddingTop: spacing.xs }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.brand} />}
          renderItem={({ item }) => (
            <BookingCard booking={item} party="customer" onPress={() => router.push(`/(customer)/booking/${item.id}` as any)} />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="cube-outline"
              title="No bookings yet"
              subtitle="Book a service or post a job to the marketplace to get started."
              action="Get an instant quote"
              onAction={() => router.push("/(customer)/new-booking" as any)}
            />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({});
