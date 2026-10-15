import { colors, fonts } from "@/src/theme/theme";

/** Shared bottom-tab styling: sits above the home indicator so it never covers content or controls. */
export function tabBarOptions(insets: { bottom: number }, active: string) {
  const bottom = Math.max(insets.bottom, 8);
  return {
    headerShown: false,
    tabBarActiveTintColor: active,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 56 + bottom, paddingBottom: bottom, paddingTop: 6 },
    tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
    tabBarItemStyle: { paddingHorizontal: 0 },
    tabBarAllowFontScaling: false,
  } as const;
}
