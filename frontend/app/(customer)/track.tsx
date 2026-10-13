import React, { useEffect, useState } from "react";
import { Keyboard, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Chip, ChipRow, Input, Loader } from "@/src/components/ui";
import { TrackingView } from "@/src/components/courier/TrackingView";
import { trackParcel } from "@/src/api/courier";
import { colors, fonts, spacing } from "@/src/theme/theme";

const RECENT_KEY = "recentTracking";

/** Customer → Track Delivery: enter the tracking number / barcode printed on the parcel label. */
export default function TrackDelivery() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code || "");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => { AsyncStorage.getItem(RECENT_KEY).then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { if (params.code) lookup(params.code); }, [params.code]); // eslint-disable-line react-hooks/exhaustive-deps

  const lookup = async (raw?: string) => {
    const c = (raw ?? code).trim().toUpperCase();
    if (!c) return;
    Keyboard.dismiss();
    setBusy(true); setError(""); setData(null);
    try {
      const d = await trackParcel(c);
      setData(d);
      const next = [c, ...recent.filter((x) => x !== c)].slice(0, 5);
      setRecent(next);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
    } catch (e: any) {
      setError(e.message || "We couldn't find a parcel for that tracking code.");
    } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Track Delivery" subtitle="Live parcel status from our depot & drivers" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }} keyboardShouldPersistTaps="handled">
        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.label}>Tracking number</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Input value={code} onChangeText={setCode} placeholder="e.g. NLP100001" autoCapitalize="characters" autoCorrect={false} leftIcon="barcode" returnKeyType="search" onSubmitEditing={() => lookup()} testID="track-input" />
            </View>
            <Button small full={false} title="Track" icon="search" onPress={() => lookup()} loading={busy} testID="track-go" />
          </View>
          <Text style={styles.hint}>It&apos;s the code printed under the barcode on your parcel label or in your delivery email.</Text>
          {recent.length > 0 ? (
            <ChipRow>
              {recent.map((r) => <Chip key={r} label={r} icon="time-outline" active={r === data?.barcode} onPress={() => { setCode(r); lookup(r); }} testID={`recent-${r}`} />)}
            </ChipRow>
          ) : null}
        </Card>

        {busy ? <Loader label="Finding your parcel…" /> : null}
        {error ? (
          <Card testID="track-error">
            <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
              <Ionicons name="alert-circle" size={22} color={colors.error} />
              <Text style={styles.error}>{error}</Text>
            </View>
          </Card>
        ) : null}
        {data ? <TrackingView data={data} /> : null}
        {!data && !busy && !error ? (
          <View style={styles.empty}>
            <Ionicons name="cube-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>Track any StreamVans parcel</Text>
            <Text style={styles.emptySub}>Removals and marketplace jobs are tracked live from My Bookings — this page is for parcels delivered on our courier rounds.</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary, marginBottom: 6 },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 17 },
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.error, flex: 1 },
  empty: { alignItems: "center", padding: spacing.xl, gap: spacing.sm, marginTop: spacing.lg },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  emptySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: "center", lineHeight: 19 },
});
