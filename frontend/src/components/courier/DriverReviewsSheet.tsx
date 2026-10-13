import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Loader, Stars } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { driverReviews } from "@/src/api/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Tap a driver on a bid card → their rating breakdown and recent customer reviews (privacy-safe). */
export function DriverReviewsSheet({ driverId, visible, onClose }: { driverId: string | null; visible: boolean; onClose: () => void }) {
  const [data, setData] = useState<any | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!visible || !driverId) return;
    setData(null); setError("");
    driverReviews(driverId).then(setData).catch((e) => setError(e.message || "Could not load reviews"));
  }, [visible, driverId]);

  const max = data ? Math.max(1, ...Object.values<number>(data.distribution || {})) : 1;
  return (
    <Sheet visible={visible} onClose={onClose} title={data ? `${data.name}'s reviews` : "Driver reviews"} testID="driver-reviews-sheet">
      {!data && !error ? <Loader /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {data ? (
        <>
          <View style={styles.head}>
            <Text style={styles.big}>{data.rating || "—"}</Text>
            <View style={{ flex: 1 }}>
              <Stars rating={data.rating} size={18} />
              <Text style={styles.sub}>{data.reviewCount} review{data.reviewCount === 1 ? "" : "s"} · {data.completedJobs} completed jobs</Text>
            </View>
          </View>
          <View style={{ marginBottom: spacing.md }}>
            {[5, 4, 3, 2, 1].map((n) => (
              <View key={n} style={styles.distRow}>
                <Text style={styles.distLabel}>{n}★</Text>
                <View style={styles.track}><View style={[styles.fill, { width: `${(100 * (data.distribution?.[String(n)] || 0)) / max}%` }]} /></View>
                <Text style={styles.distCount}>{data.distribution?.[String(n)] || 0}</Text>
              </View>
            ))}
          </View>
          {data.reviews.length === 0 ? <Text style={styles.sub}>No written reviews yet — ratings above come from completed jobs.</Text> : data.reviews.map((r: any, i: number) => (
            <View key={i} style={styles.review} testID={`driver-review-${i}`}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Stars rating={r.rating} />
                <Text style={styles.sub}>{r.customer} · {r.date}</Text>
              </View>
              <Text style={styles.job}>{r.jobType}{r.route ? ` · ${r.route}` : ""}</Text>
              {r.review ? <Text style={styles.text}>“{r.review}”</Text> : null}
            </View>
          ))}
        </>
      ) : null}
    </Sheet>
  );
}

/** Small tappable rating line used on bid cards. */
export function DriverRatingLink({ driver, onPress }: { driver: any; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.link} hitSlop={6} testID={`driver-reviews-${driver.id || driver.driverId || "x"}`}>
      <Stars rating={driver.rating} />
      <Text style={styles.linkText}>{driver.rating || 0} ({driver.reviewCount || 0}) · {driver.badge}</Text>
      <Ionicons name="chevron-forward" size={14} color={colors.brand} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  error: { fontFamily: fonts.medium, fontSize: 13, color: colors.error },
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md },
  big: { fontFamily: fonts.display, fontSize: 40, color: colors.brandDark },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  distRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 2 },
  distLabel: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary, width: 26 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.surfaceSubtle, overflow: "hidden" },
  fill: { height: 8, backgroundColor: colors.accent },
  distCount: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, width: 22, textAlign: "right" },
  review: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  job: { fontFamily: fonts.medium, fontSize: 12, color: colors.text, marginTop: 4 },
  text: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, fontStyle: "italic", marginTop: 4, lineHeight: 19 },
  link: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28, alignSelf: "flex-start", paddingVertical: 2, paddingRight: 6, borderRadius: radius.sm },
  linkText: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand },
});
