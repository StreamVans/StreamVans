import * as ImagePicker from "expo-image-picker";
import { Linking } from "react-native";

const toDataUrl = (res: ImagePicker.ImagePickerResult): string | null => {
  const asset = res.canceled ? null : res.assets?.[0];
  return asset?.base64 ? `data:image/jpeg;base64,${asset.base64}` : null;
};

/**
 * Choose ONE photo with the system picker. On Android this is the Photo Picker (Google Play
 * "Photo and Video Permissions" policy): the user hands the app a single image, so the app
 * declares and requests NO READ_MEDIA_IMAGES / READ_MEDIA_VIDEO / storage permission.
 * iOS uses PHPicker, which is permission-free as well. Returns null on cancel.
 */
export async function pickImage(): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.5,
    base64: true,
  });
  return toDataUrl(res);
}

/** Camera capture — the only media permission the app asks for, requested on tap, never on launch.
 * Redirects to Settings when permanently blocked; returns null on cancel/denial (never dead-ends). */
export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    if (!perm.canAskAgain) Linking.openSettings().catch(() => {});
    return null;
  }
  return toDataUrl(await ImagePicker.launchCameraAsync({ quality: 0.5, base64: true }));
}
