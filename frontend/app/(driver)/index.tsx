import { useCallback, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { BookingCard } from "@/src/components/BookingCard";
import { Sheet } from "@/src/components/Sheet";
import { Badge, Button, Card, EmptyState, Field, Input, Loader, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { gbp, serviceLabel, formatDateShort, vehicleLabel } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function DriverJobs() {
  const toast = useToast();
  const [tab, setTab] = useState<"available" | "mine">("available");
  const [approved, setApproved] = useState(true);
  const [jobs, setJobs] = useState<any[]>([]);
  const [mine, setMine] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [bidJob, setBidJob] = useState<any>(null);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [feed, my] = await Promise.all([api("/driver/jobs"), api("/bookings")]);
      setApproved(!!feed.approved);
      setJobs(feed.jobs || []);
      setMine(my || []);
    } catch (e: any) {
      toast.show(e.message || "Could not load jobs", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openBid = (job: any) => {
    setBidJob(job);
    setAmount(String(job.budget || job.quote_amount || ""));
    setMessage("");
  };

  const submitBid = async () => {
    if (!amount) return toast.show("Enter your bid amount", "error");
    setBusy(true);
    try {
      await api(`/jobs/${bidJob.id}/bid`, { method: "POST", body: { amount: Number(amount), message } });
      toast.show("Bid submitted!", "success");
      setBidJob(null);
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not bid", "error");
    } finally {
      setBusy(false);
    }
  };

  const acceptJob = async (job: any) => {
    try {
      await api(`/bookings/${job.id}/accept`, { method: "POST" });
      toast.show("Job accepted!", "success");
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not accept", "error");
    }
  };

  const renderAvailable = ({ item }: { item: any }) => (
    <Card flat style={{ marginBottom: spacing.md }} testID={`job-${item.id}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={styles.svc}>{serviceLabel(item.service)}</Text>
        <Badge label={item.type === "marketplace" ? "Marketplace" : "Direct"} color={item.type === "marketplace" ? colors.accent : colors.brand} bg={item.type === "marketplace" ? colors.accentTint : colors.brandTint} />
      </View>
      <View style={styles.routeRow}>
        <Ionicons name="location" size={14} color={colors.brand} />
        <Text style={styles.route} numberOfLines={1}>{item.pickup_postcode}</Text>
        <Ionicons name="arrow-forward" size={13} color={colors.textMuted} />
        <Ionicons name="flag" size={14} color={colors.accent} />
        <Text style={styles.route} numberOfLines={1}>{item.dropoff_postcode}</Text>
      </View>
      <Text style={styles.jobMeta}>{formatDateShort(item.date)} · {item.time_slot} · {vehicleLabel(item.vehicle_type)} · ~{item.distance_km} km</Text>
      {item.items ? <Text style={styles.jobItems} numberOfLines={2}>{item.items}</Text> : null}
      <View style={styles.jobFooter}>
        <View>
          <Text style={styles.priceLabel}>{item.type === "marketplace" ? "Customer budget" : "Job value"}</Text>
          <Text style={styles.price}>{gbp(item.type === "marketplace" ? item.budget : item.quote_amount)}</Text>
        </View>
        {item.type === "marketplace" ? (
          item.already_bid ? (
            <Badge label="Bid placed" color={colors.success} bg={colors.successTint} icon="checkmark" />
          ) : (
            <Button title="Place bid" small full={false} icon="pricetag" variant="driver" onPress={() => openBid(item)} testID={`bid-btn-${item.id}`} />
          )
        ) : (
          <Button title="Accept job" small full={false} icon="checkmark" onPress={() => acceptJob(item)} testID={`accept-btn-${item.id}`} />
        )}
      </View>
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Available Jobs" subtitle="Bid & accept transport jobs" variant="driver" />

      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <Segmented value={tab} onChange={setTab} options={[{ key: "available", label: "Available" }, { key: "mine", label: "My Jobs" }]} testID="job-tabs" />
      </View>

      {!approved && (
        <Pressable style={styles.pendingBanner} onPress={() => router.push("/(driver)/verification" as any)} testID="pending-banner">
          <Ionicons name="alert-circle" size={20} color={colors.warning} />
          <Text style={styles.pendingText}>Your account is pending verification. Complete your documents to start bidding.</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.warning} />
        </Pressable>
      )}

      {loading ? (
        <Loader label="Loading jobs…" />
      ) : tab === "available" ? (
        <FlatList
          data={jobs}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          renderItem={renderAvailable}
          ListEmptyComponent={<EmptyState icon="trail-sign-outline" title="No jobs available" subtitle="No jobs in your area right now. Check back soon — new jobs appear here." />}
        />
      ) : (
        <FlatList
          data={mine}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          renderItem={({ item }) => <BookingCard booking={item} party="driver" onPress={() => router.push(`/(driver)/job/${item.id}` as any)} />}
          ListEmptyComponent={<EmptyState icon="briefcase-outline" title="No assigned jobs" subtitle="Jobs you accept or win will appear here." />}
        />
      )}

      <Sheet visible={!!bidJob} onClose={() => setBidJob(null)} title="Place your bid">
        {bidJob && (
          <>
            <Text style={styles.bidSub}>{serviceLabel(bidJob.service)} · {bidJob.pickup_postcode} → {bidJob.dropoff_postcode}</Text>
            <Field label="Your price (£)">
              <Input value={amount} onChangeText={setAmount} keyboardType="number-pad" leftIcon="cash" testID="bid-amount" />
            </Field>
            <Field label="Message to customer (optional)">
              <Input value={message} onChangeText={setMessage} placeholder="e.g. Experienced, fully insured, can do this date." multiline style={{ minHeight: 70, textAlignVertical: "top" }} testID="bid-message" />
            </Field>
            <View style={styles.commissionNote}>
              <Ionicons name="information-circle" size={14} color={colors.textMuted} />
              <Text style={styles.commissionText}>StreamVans takes 5% commission. You keep {gbp(Number(amount || 0) * 0.95)}.</Text>
            </View>
            <Button title="Submit bid" icon="send" loading={busy} onPress={submitBid} variant="driver" testID="submit-bid" />
          </>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  svc: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md },
  route: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, maxWidth: "38%" },
  jobMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.sm },
  jobItems: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  jobFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  priceLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted },
  price: { fontFamily: fonts.display, fontSize: 18, color: colors.text },
  pendingBanner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningTint, marginHorizontal: spacing.lg, marginBottom: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  pendingText: { flex: 1, fontFamily: fonts.medium, fontSize: 13, color: "#9A6A00" },
  bidSub: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, marginBottom: spacing.md },
  commissionNote: { flexDirection: "row", gap: 6, alignItems: "center", marginBottom: spacing.md },
  commissionText: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
});
