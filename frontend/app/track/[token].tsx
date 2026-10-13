import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Loader } from "@/src/components/ui";
import { TrackingView } from "@/src/components/courier/TrackingView";
import { trackParcel } from "@/src/api/courier";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Public deep link: /track/<token or barcode> — no login needed (what recipients get by email / on the website). */
export default function PublicTrack() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    trackParcel(String(token)).then(setData).catch((e) => setError(e.message || "Parcel not found"));
  }, [token]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Parcel tracking" subtitle="StreamVans courier" back onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        {!data && !error ? <Loader label="Finding your parcel…" /> : null}
        {error ? (
          <Card>
            <Text style={styles.error}>{error}</Text>
            <Button title="Go to StreamVans" icon="home" variant="outline" onPress={() => router.replace("/")} style={{ marginTop: spacing.md }} />
          </Card>
        ) : null}
        {data ? <TrackingView data={data} /> : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  error: { fontFamily: fonts.medium, fontSize: 14, color: colors.error },
});
