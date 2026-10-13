import React, { useEffect, useRef, useState } from "react";
import { Linking, Platform, StyleSheet, Switch, Text, View } from "react-native";
import * as Location from "expo-location";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Button } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { sendDriverLocation } from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Driver-side live location sharing for an active job (foreground only).
 *  Follows the permissions contract: contextual ask on user intent, handles
 *  denied / permanently-blocked with an Open Settings escape hatch. */
export function LiveLocationShare({ jobId }: { jobId: string }) {
  const toast = useToast();
  const [sharing, setSharing] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [lastSent, setLastSent] = useState("");
  const subRef = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => () => { subRef.current?.remove(); }, []);

  const stop = () => {
    subRef.current?.remove();
    subRef.current = null;
    setSharing(false);
  };

  const start = async () => {
    let perm = await Location.getForegroundPermissionsAsync();
    if (!perm.granted && (perm.canAskAgain || perm.status === Location.PermissionStatus.UNDETERMINED)) {
      perm = await Location.requestForegroundPermissionsAsync();
    }
    if (!perm.granted) {
      setBlocked(!perm.canAskAgain);
      toast.show("Location permission is needed to share your position with the customer", "error");
      return;
    }
    setBlocked(false);
    try {
      subRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 15000, distanceInterval: 30 },
        async (pos) => {
          try {
            await sendDriverLocation(jobId, pos.coords.latitude, pos.coords.longitude);
            setLastSent(new Date().toLocaleTimeString().slice(0, 5));
          } catch { /* transient network errors — next tick will retry */ }
        },
      );
      setSharing(true);
      toast.show("Live location on — the customer can now follow you", "success");
    } catch (e: any) {
      toast.show(e.message || "Could not start location sharing", "error");
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Ionicons name="navigate-circle" size={22} color={sharing ? colors.success : colors.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Share live location</Text>
          <Text style={styles.meta}>
            {sharing
              ? `Customer can see you on the map${lastSent ? ` · updated ${lastSent}` : ""}`
              : "Lets the customer follow your van on a map during this job."}
          </Text>
        </View>
        <Switch value={sharing} onValueChange={(v) => (v ? start() : stop())} trackColor={{ true: colors.success }} testID={`share-location-${jobId}`} />
      </View>
      {blocked && Platform.OS !== "web" && (
        <Button small title="Open Settings to allow location" icon="settings" variant="outline" onPress={() => Linking.openSettings()} style={{ marginTop: spacing.sm }} />
      )}
      {sharing && (
        <Text style={styles.note}>Keep the app open while sharing — background tracking needs the installed app build, not Expo Go.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  title: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, marginTop: 2, lineHeight: 15 },
  note: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 15 },
});
