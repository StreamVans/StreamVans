import { Linking, Platform } from "react-native";

/** Open turn-by-turn directions to an address in the platform maps app. */
export function openMaps(address?: string) {
  if (!address) return;
  const q = encodeURIComponent(address);
  const url = Platform.OS === "ios"
    ? `http://maps.apple.com/?daddr=${q}`
    : `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  Linking.openURL(url);
}
