import { Alert, Platform } from "react-native";

/** Confirm a destructive action. Alert.alert buttons are a no-op on react-native-web, so use window.confirm there. */
export function confirmAction(title: string, message: string, onConfirm: () => void, confirmLabel = "Confirm", destructive = true) {
  if (Platform.OS === "web") {
    // eslint-disable-next-line no-alert
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: destructive ? "destructive" : "default", onPress: onConfirm },
  ]);
}
