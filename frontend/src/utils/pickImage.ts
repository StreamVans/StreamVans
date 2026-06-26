import * as ImagePicker from "expo-image-picker";
import { Linking } from "react-native";

// Contextual permission handling: ask only on intent, redirect to settings if
// permanently blocked, and never dead-end — returns null on cancel/denial.
export async function pickImage(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    if (!perm.canAskAgain) Linking.openSettings().catch(() => {});
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.5,
    base64: true,
  });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset?.base64) return null;
  return `data:image/jpeg;base64,${asset.base64}`;
}

export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    if (!perm.canAskAgain) Linking.openSettings().catch(() => {});
    return null;
  }
  const res = await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true });
  const asset = res.canceled ? null : res.assets?.[0];
  if (!asset?.base64) return null;
  return `data:image/jpeg;base64,${asset.base64}`;
}
