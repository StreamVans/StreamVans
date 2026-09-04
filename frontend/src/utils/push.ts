import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

/** Register this device for Emergent managed push, keyed to the app user id
 *  (customer email / driver id). Safe no-op on web, Expo Go and denial. */
export async function registerForPush(userId: string) {
  if (Platform.OS === "web" || !userId) return;
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return;
    const tokenResp = await Notifications.getDevicePushTokenAsync();
    await fetch(`${BASE}/api/register-push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId, platform: Platform.OS, device_token: String(tokenResp.data) }),
    });
  } catch {
    /* Expo Go / simulators can't fetch native push tokens — ignore silently */
  }
}
