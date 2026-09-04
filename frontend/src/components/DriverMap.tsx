import React from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { timeAgo } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Loc = { lat: number; lng: number; at?: string };

/** Native live-tracking map (Apple Maps on iOS / Google Maps on Android). */
export function DriverMap({ location }: { location: Loc }) {
  return (
    <View style={styles.wrap}>
      <MapView
        style={styles.map}
        region={{
          latitude: location.lat,
          longitude: location.lng,
          latitudeDelta: 0.04,
          longitudeDelta: 0.04,
        }}
      >
        <Marker
          coordinate={{ latitude: location.lat, longitude: location.lng }}
          title="Your driver"
          description="Live location"
        />
      </MapView>
      {location.at ? <Text style={styles.updated}>Updated {timeAgo(location.at)}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  map: { height: 220, width: "100%" },
  updated: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSecondary, padding: spacing.sm, textAlign: "center" },
});
