import { useCallback, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Timeline } from "@/src/components/Timeline";
import { Sheet } from "@/src/components/Sheet";
import { Badge, Button, Card, Divider, Field, Input, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { pickImage } from "@/src/utils/pickImage";
import { gbp, serviceLabel, statusMeta, vehicleLabel, formatDate } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

export default function DriverJobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [b, setB] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [podOpen, setPodOpen] = useState(false);
  const [before, setBefore] = useState<string[]>([]);
  const [after, setAfter] = useState<string[]>([]);
  const [signature, setSignature] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setB(await api(`/bookings/${id}`));
    } catch (e: any) {
      toast.show(e.message || "Could not load job", "error");
    } finally {
      setLoading(false);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !b) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Job" back variant="driver" />
        <Loader />
      </View>
    );
  }

  const sm = statusMeta(b.status);
  const payout = Math.round(b.quote_amount * 0.95 * 100) / 100;

  const act = async (path: string, ok: string) => {
    setBusy(true);
    try {
      await api(path, { method: "POST" });
      toast.show(ok, "success");
      load();
    } catch (e: any) {
      toast.show(e.message || "Action failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const addPhoto = async (which: "before" | "after") => {
    const uri = await pickImage();
    if (!uri) return toast.show("No photo added. Check permissions.", "info");
    if (which === "before") setBefore((p) => [...p, uri]);
    else setAfter((p) => [...p, uri]);
  };

  const complete = async () => {
    if (!signature) return toast.show("Enter the customer's name to confirm delivery", "error");
    setBusy(true);
    try {
      await api(`/bookings/${id}/complete`, { method: "POST", body: { before_photos: before, after_photos: after, signature_name: signature } });
      setPodOpen(false);
      toast.show("Job completed — payout pending!", "success");
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not complete", "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={b.reference} subtitle={serviceLabel(b.service)} back variant="driver" right={<Badge label={sm.label} color="#fff" bg="rgba(255,255,255,0.2)" icon={sm.icon} />} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg }}>
        <Card style={{ backgroundColor: colors.brandDark }}>
          <Text style={styles.payLabel}>Your payout (95%)</Text>
          <Text style={styles.payValue}>{gbp(payout)}</Text>
          <Text style={styles.paySub}>Job value {gbp(b.quote_amount)} · StreamVans 5% = {gbp(b.commission)}</Text>
        </Card>

        <Card>
          <Text style={styles.h}>Route</Text>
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
          <Button title="Open in Maps" icon="navigate" variant="ghost" small style={{ marginTop: spacing.md }} onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(b.dropoff + " " + b.dropoff_postcode)}`)} testID="open-maps" />
          <Text style={styles.muted}>{formatDate(b.date)} · {b.time_slot} · {vehicleLabel(b.vehicle_type)} · ~{b.distance_km} km</Text>
        </Card>

        <Card>
          <Text style={styles.h}>Status</Text>
          <Timeline status={b.status} />
        </Card>

        {b.customer_name && (
          <Card>
            <Text style={styles.h}>Customer</Text>
            <Text style={styles.driverName}>{b.customer_name}</Text>
            {b.customer_phone ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
                <Button title="Call" icon="call" small onPress={() => Linking.openURL(`tel:${b.customer_phone}`)} />
                <Button title="WhatsApp" icon="logo-whatsapp" small variant="success" onPress={() => Linking.openURL(`https://wa.me/${(b.customer_phone || "").replace(/[^0-9]/g, "")}`)} />
              </View>
            ) : (
              <Text style={styles.muted}>Contact unlocks once the deposit is confirmed.</Text>
            )}
          </Card>
        )}

        {b.items ? (
          <Card>
            <Text style={styles.h}>Items / notes</Text>
            <Text style={styles.muted}>{b.items}</Text>
            {b.photos && b.photos.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginTop: spacing.md }}>
                {b.photos.map((p: string, i: number) => <Image key={i} source={{ uri: p }} style={styles.photo} contentFit="cover" />)}
              </ScrollView>
            )}
          </Card>
        ) : null}

        {b.status === "completed" && (
          <Card>
            <Text style={styles.h}>Proof of delivery</Text>
            {b.signature_name ? <Text style={styles.muted}>Signed by: {b.signature_name}</Text> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, marginTop: spacing.md }}>
              {[...(b.before_photos || []), ...(b.after_photos || [])].map((p: string, i: number) => <Image key={i} source={{ uri: p }} style={styles.photo} contentFit="cover" />)}
            </ScrollView>
          </Card>
        )}

        {/* Actions */}
        {b.status === "assigned" && <Button title="Start job (en route)" icon="navigate" loading={busy} onPress={() => act(`/bookings/${id}/start`, "Job started — customer notified")} variant="driver" testID="start-job" />}
        {b.status === "en_route" && <Button title="Complete with proof of delivery" icon="checkmark-done" onPress={() => setPodOpen(true)} variant="driver" testID="complete-job" />}
      </ScrollView>

      <Sheet visible={podOpen} onClose={() => setPodOpen(false)} title="Proof of delivery">
        <Text style={styles.muted}>Capture before/after photos and the customer name to confirm completion.</Text>
        <Field label="Before photos">
          <PhotoStrip photos={before} onAdd={() => addPhoto("before")} testID="before" />
        </Field>
        <Field label="After photos">
          <PhotoStrip photos={after} onAdd={() => addPhoto("after")} testID="after" />
        </Field>
        <Field label="Customer signature (type name)">
          <Input value={signature} onChangeText={setSignature} placeholder="Customer's name" leftIcon="create" testID="signature-name" />
        </Field>
        <Button title="Complete job" icon="checkmark" loading={busy} onPress={complete} variant="success" testID="submit-pod" />
      </Sheet>
    </View>
  );
}

function PhotoStrip({ photos, onAdd, testID }: { photos: string[]; onAdd: () => void; testID: string }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {photos.map((p, i) => <Image key={i} source={{ uri: p }} style={styles.podPhoto} contentFit="cover" />)}
      <Pressable style={styles.addPhoto} onPress={onAdd} testID={`add-${testID}`}>
        <Ionicons name="camera" size={20} color={colors.brand} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  payLabel: { fontFamily: fonts.medium, fontSize: 13, color: "rgba(255,255,255,0.7)" },
  payValue: { fontFamily: fonts.display, fontSize: 30, color: "#fff", marginTop: 4 },
  paySub: { fontFamily: fonts.regular, fontSize: 12, color: "rgba(255,255,255,0.6)", marginTop: spacing.sm },
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.md },
  muted: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 20, marginTop: spacing.sm },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  rdot: { width: 12, height: 12, borderRadius: 6 },
  routeLine: { width: 2, height: 18, backgroundColor: colors.border, marginLeft: 5, marginVertical: 2 },
  rlabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted },
  raddr: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginTop: 1 },
  driverName: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  photo: { width: 90, height: 90, borderRadius: radius.md },
  podPhoto: { width: 64, height: 64, borderRadius: radius.md },
  addPhoto: { width: 64, height: 64, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.brandTintBorder, borderStyle: "dashed", backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
});
