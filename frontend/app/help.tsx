import { View } from "react-native";
import { ScreenHeader } from "@/src/components/Header";
import { SupportContent } from "@/src/components/SupportContent";
import { colors } from "@/src/theme/theme";

/** Public Help & Support — reachable from the welcome page before sign-in. */
export default function HelpScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }} testID="help-screen">
      <ScreenHeader title="Help & Support" subtitle="Answers and ways to reach us" back />
      <SupportContent />
    </View>
  );
}
