import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Button } from "@/src/components/ui";
import { timeAgo } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Loc = { lat: number; lng: number; at?: string };

/** Web fallback: native maps aren't available in the browser preview, so show
 *  the live position with a one-tap open in Google Maps. */
export function DriverMap({ location }: { location: Loc }) {
  return (
    <View style={styles.wrap}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Ionicons name="navigate-circle" size={26} color={colors.success} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Driver is sharing live location</Text>
          <Text style={styles.meta}>
            {location.lat.toFixed(4)}, {location.lng.toFixed(4)}
            {location.at ? ` · updated ${timeAgo(location.at)}` : ""}
          </Text>
        </View>
      </View>
      <Button
        small
        title="Open live map"
        icon="map"
        onPress={() => Linking.openURL(`https://www.google.com/maps?q=${location.lat},${location.lng}`)}
        style={{ marginTop: spacing.md }}
        testID="open-live-map"
      />
      <Text style={styles.note}>The in-app map appears on the installed iOS/Android app.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: spacing.md },
  title: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  note: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: spacing.sm },
});
