import { useCallback, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Timeline } from "@/src/components/Timeline";
import { PaymentSheet } from "@/src/components/PaymentSheet";
import { Sheet } from "@/src/components/Sheet";
import { WhatsAppActions } from "@/src/components/WhatsAppBar";
import { Badge, Button, Card, Divider, Input, Loader, Stars } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { gbp, serviceLabel, statusMeta, vehicleLabel, formatDate } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [b, setB] = useState<any>(null);
  const [bids, setBids] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pay, setPay] = useState<{ amount: number; title: string; run: () => Promise<void> } | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const load = useCallback(async () => {
    try {
      const data = await api(`/bookings/${id}`);
      setB(data);
      if (data.type === "marketplace") {
        const bd = await api(`/bookings/${id}/bids`);
        setBids(bd || []);
      }
    } catch (e: any) {
      toast.show(e.message || "Could not load booking", "error");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !b) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Booking" back />
        <Loader label="Loading booking…" />
      </View>
    );
  }

  const sm = statusMeta(b.status);

  const payDeposit = () =>
    setPay({
      amount: b.deposit_amount,
      title: "Pay 30% deposit",
      run: async () => {
        await api(`/bookings/${id}/deposit`, { method: "POST" });
        setPay(null);
        toast.show("Deposit paid — booking confirmed!", "success");
        load();
      },
    });

  const acceptBid = (bid: any) =>
    setPay({
      amount: Math.round(bid.amount * 0.3 * 100) / 100,
      title: `Accept ${bid.driver_name}'s bid`,
      run: async () => {
        await api(`/bids/${bid.id}/accept`, { method: "POST" });
        setPay(null);
        toast.show("Driver booked — details unlocked!", "success");
        load();
      },
    });

  const submitReview = async () => {
    try {
      await api(`/bookings/${id}/review`, { method: "POST", body: { rating, comment } });
      setReviewOpen(false);
      toast.show("Thanks for your review!", "success");
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not submit review", "error");
    }
  };

  const cancel = async () => {
    try {
      await api(`/bookings/${id}/cancel`, { method: "POST" });
      toast.show("Booking cancelled", "info");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const showPayDeposit = b.type === "direct" && b.status === "quoted" && !b.deposit_paid;
  const showBids = b.type === "marketplace" && b.status === "open";
  const showReview = b.status === "completed";
  const canCancel = !["completed", "cancelled"].includes(b.status);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={b.reference} subtitle={serviceLabel(b.service)} back right={<Badge label={sm.label} color="#fff" bg="rgba(255,255,255,0.2)" icon={sm.icon} />} />

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg }} showsVerticalScrollIndicator={false}>
        {/* Route map-style card */}
        <Card flat>
          <View style={styles.mapStub}>
            <Ionicons name="map" size={26} color={colors.brand} />
            <Text style={styles.mapDist}>~{b.distance_km} km route</Text>
          </View>
          <View style={styles.routeRow}>
            <View style={[styles.rdot, { backgroundColor: colors.brand }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rlabel}>Pickup</Text>
              <Text style={styles.raddr}>{b.pickup} · {b.pickup_postcode}</Text>
            </View>
          </View>
          <View style={styles.routeLine} />
          <View style={styles.routeRow}>
            <View style={[styles.rdot, { backgroundColor: colors.accent }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.rlabel}>Drop-off</Text>
              <Text style={styles.raddr}>{b.dropoff} · {b.dropoff_postcode}</Text>
            </View>
          </View>
          <View style={styles.metaGrid}>
            <Meta icon="calendar" label="Date" value={`${formatDate(b.date)} · ${b.time_slot}`} />
            <Meta icon="cube" label="Vehicle" value={vehicleLabel(b.vehicle_type)} />
          </View>
        </Card>

        {/* Status timeline */}
        <Card>
          <Text style={styles.h}>Status</Text>
          <Timeline status={b.status} />
        </Card>

        {/* Pay deposit */}
        {showPayDeposit && (
          <Card style={{ backgroundColor: colors.successTint }}>
            <Text style={styles.h}>Confirm your booking</Text>
            <Text style={styles.muted}>Pay a {COMPANY.depositPct} deposit of {gbp(b.deposit_amount)} to confirm. Balance {gbp(b.balance_due)} due on completion.</Text>
            <View style={{ marginTop: spacing.md }}>
              <Button title={`Pay ${gbp(b.deposit_amount)} deposit`} icon="card" variant="success" onPress={payDeposit} testID="pay-deposit" />
            </View>
          </Card>
        )}

        {/* Marketplace bids */}
        {showBids && (
          <Card>
            <Text style={styles.h}>Driver bids ({bids.length})</Text>
            {bids.length === 0 ? (
              <Text style={styles.muted}>No bids yet. Verified drivers will bid shortly and you will be notified.</Text>
            ) : (
              bids.map((bid) => (
                <View key={bid.id} style={styles.bid} testID={`bid-${bid.id}`}>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Text style={styles.bidName}>{bid.driver_name}</Text>
                      <Stars rating={bid.driver_rating} size={12} />
                    </View>
                    {bid.message ? <Text style={styles.bidMsg} numberOfLines={2}>{bid.message}</Text> : null}
                    <Text style={styles.bidAmount}>{gbp(bid.amount)}</Text>
                  </View>
                  <Button title="Accept" small full={false} onPress={() => acceptBid(bid)} testID={`accept-${bid.id}`} />
                </View>
              ))
            )}
            <Text style={styles.lockNote}>
              <Ionicons name="lock-closed" size={11} color={colors.textMuted} /> Driver contact details unlock after you accept a bid and pay the deposit.
            </Text>
          </Card>
        )}

        {/* Driver card (after deposit) */}
        {b.driver_name && b.deposit_paid && (
          <Card>
            <Text style={styles.h}>Your driver</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={styles.driverAvatar}><Ionicons name="person" size={22} color="#fff" /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.driverName}>{b.driver_name}</Text>
                <Text style={styles.muted}>{b.driver_phone || "Contact via StreamVans"}</Text>
              </View>
            </View>
            {b.driver_phone && (
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                <Button title="Call" icon="call" small onPress={() => Linking.openURL(`tel:${b.driver_phone}`)} />
                <Button title="WhatsApp" icon="logo-whatsapp" small variant="success" onPress={() => Linking.openURL(`https://wa.me/${(b.driver_phone || "").replace(/[^0-9]/g, "")}`)} />
              </View>
            )}
          </Card>
        )}

        {/* Price summary */}
        <Card>
          <Text style={styles.h}>Price summary</Text>
          <PriceRow label="Subtotal (excl. VAT)" value={gbp(b.subtotal)} />
          <PriceRow label="VAT at 20%" value={gbp(b.vat)} />
          <Divider style={{ marginVertical: spacing.sm }} />
          <PriceRow label="Total" value={gbp(b.quote_amount)} bold />
          <PriceRow label="Deposit (30%)" value={gbp(b.deposit_amount)} />
          <PriceRow label={b.deposit_paid ? "Balance due" : "Balance on booking"} value={gbp(b.balance_due)} />
          {b.budget ? <PriceRow label="Your posted budget" value={gbp(b.budget)} /> : null}
        </Card>

        {/* Items + photos */}
        {(b.items || (b.photos && b.photos.length > 0)) && (
          <Card>
            <Text style={styles.h}>Items</Text>
            {b.items ? <Text style={styles.muted}>{b.items}</Text> : null}
            {b.photos && b.photos.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginTop: spacing.md }}>
                {b.photos.map((p: string, i: number) => (
                  <Image key={i} source={{ uri: p }} style={styles.photo} contentFit="cover" />
                ))}
              </ScrollView>
            )}
          </Card>
        )}

        {/* Proof of delivery */}
        {b.status === "completed" && (b.signature_name || (b.after_photos && b.after_photos.length > 0)) && (
          <Card>
            <Text style={styles.h}>Proof of delivery</Text>
            {b.signature_name ? <Text style={styles.muted}>Signed by: {b.signature_name}</Text> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginTop: spacing.md }}>
              {[...(b.before_photos || []), ...(b.after_photos || [])].map((p: string, i: number) => (
                <Image key={i} source={{ uri: p }} style={styles.photo} contentFit="cover" />
              ))}
            </ScrollView>
          </Card>
        )}

        {/* Review */}
        {showReview && (
          <Button title="Leave a review" icon="star" variant="outline" onPress={() => setReviewOpen(true)} testID="leave-review" />
        )}

        {/* WhatsApp */}
        <Card>
          <Text style={styles.h}>Need help with this booking?</Text>
          <WhatsAppActions reference={b.reference} bookingId={b.id} />
        </Card>

        {canCancel && (
          <Button title="Cancel booking" icon="close-circle" variant="ghost" onPress={cancel} testID="cancel-booking" />
        )}
      </ScrollView>

      {pay && (
        <PaymentSheet
          visible={!!pay}
          onClose={() => setPay(null)}
          amount={pay.amount}
          title={pay.title}
          subtitle={`${b.reference} · ${serviceLabel(b.service)}`}
          onPay={pay.run}
        />
      )}

      <Sheet visible={reviewOpen} onClose={() => setReviewOpen(false)} title="Rate your experience">
        <View style={{ alignItems: "center", marginBottom: spacing.lg }}>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable key={i} onPress={() => setRating(i)} testID={`star-${i}`}>
                <Ionicons name={i <= rating ? "star" : "star-outline"} size={36} color={colors.star} />
              </Pressable>
            ))}
          </View>
        </View>
        <Input value={comment} onChangeText={setComment} placeholder="Tell us how it went (optional)" multiline style={{ minHeight: 80, textAlignVertical: "top" }} testID="review-comment" />
        <View style={{ marginTop: spacing.md }}>
          <Button title="Submit review" icon="checkmark" onPress={submitReview} testID="submit-review" />
        </View>
      </Sheet>
    </View>
  );
}

function Meta({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <View style={{ flex: 1, flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
      <Ionicons name={icon as any} size={16} color={colors.textMuted} />
      <View>
        <Text style={styles.metaLabel}>{label}</Text>
        <Text style={styles.metaValue}>{value}</Text>
      </View>
    </View>
  );
}

function PriceRow({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.priceRow}>
      <Text style={[styles.priceLabel, bold && { fontFamily: fonts.semibold, color: colors.text }]}>{label}</Text>
      <Text style={[styles.priceValue, bold && { fontFamily: fonts.display, fontSize: 18 }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.md },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  mapStub: { height: 80, borderRadius: radius.md, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center", marginBottom: spacing.md, gap: 4 },
  mapDist: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rdot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, height: 18, backgroundColor: colors.border, marginLeft: 5, marginVertical: 2 },
  rlabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  raddr: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 1 },
  metaGrid: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  metaLabel: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted },
  metaValue: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  bid: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  bidName: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  bidMsg: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  bidAmount: { fontFamily: fonts.display, fontSize: 18, color: colors.brand, marginTop: 4 },
  lockNote: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.md, lineHeight: 17 },
  driverAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brand, alignItems: "center", justifyContent: "center" },
  driverName: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  photo: { width: 90, height: 90, borderRadius: radius.md },
  priceRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  priceLabel: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary },
  priceValue: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
});
