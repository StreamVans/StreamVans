import React from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { colors, fonts, fontSize, radius, shadow, spacing } from "@/src/theme/theme";

/* ---------------------------------------------------------------- Logo */
export function Logo({ size = 22, light = false, withLtd = false, textOnly = false }: { size?: number; light?: boolean; withLtd?: boolean; textOnly?: boolean }) {
  const stream = light ? "#FFFFFF" : colors.brand;
  const vans = light ? "#9CC4F2" : colors.brandDark;
  return (
    <View style={{ flexDirection: "row", alignItems: "center" }} accessibilityRole="header" accessibilityLabel="StreamVans">
      {!textOnly && (
        <Image
          source={require("@/assets/images/logo.png")}
          style={{ width: size * 1.6, height: size * 1.6, borderRadius: size * 0.4, marginRight: 8 }}
        />
      )}
      <View style={{ flexDirection: "row", alignItems: "baseline" }}>
        <Text style={{ fontFamily: fonts.display, fontSize: size, color: stream, letterSpacing: -0.5 }} maxFontSizeMultiplier={1.2}>Stream</Text>
        <Text style={{ fontFamily: fonts.display, fontSize: size, color: vans, letterSpacing: -0.5 }} maxFontSizeMultiplier={1.2}>Vans</Text>
        {withLtd && (
          <Text style={{ fontFamily: fonts.medium, fontSize: size * 0.5, color: light ? "#9CC4F2" : colors.textMuted, marginLeft: 4 }}>
            Ltd
          </Text>
        )}
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- Button */
type ButtonVariant = "primary" | "secondary" | "success" | "outline" | "ghost" | "danger" | "driver";
export function Button({
  title,
  onPress,
  variant = "primary",
  icon,
  iconRight,
  loading,
  disabled,
  full = true,
  small,
  style,
  testID,
  accessibilityLabel,
}: {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  icon?: string;
  iconRight?: string;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  small?: boolean;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const v = BTN[variant];
  const isDisabled = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title || undefined}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: v.bg, borderColor: v.border },
        small && { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 40 },
        full && { alignSelf: "stretch" },
        pressed && !isDisabled && { opacity: 0.85, transform: [{ scale: 0.99 }] },
        isDisabled && { opacity: 0.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.fg} />
      ) : (
        <View style={styles.btnInner}>
          {icon && <Ionicons name={icon as any} size={small ? 16 : 18} color={v.fg} />}
          {title ? <Text style={[styles.btnText, { color: v.fg, fontSize: small ? 14 : 15 }]} maxFontSizeMultiplier={1.3}>{title}</Text> : null}
          {iconRight && <Ionicons name={iconRight as any} size={small ? 16 : 18} color={v.fg} />}
        </View>
      )}
    </Pressable>
  );
}

const BTN: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.brand, fg: "#fff", border: colors.brand },
  secondary: { bg: colors.brandDark, fg: "#fff", border: colors.brandDark },
  success: { bg: colors.success, fg: "#fff", border: colors.success },
  driver: { bg: colors.accent, fg: "#fff", border: colors.accent },
  danger: { bg: colors.error, fg: "#fff", border: colors.error },
  outline: { bg: "transparent", fg: colors.brand, border: colors.brand },
  ghost: { bg: colors.surfaceSubtle, fg: colors.text, border: colors.surfaceSubtle },
};

/* ---------------------------------------------------------------- Card */
export function Card({
  children,
  style,
  onPress,
  testID,
  flat,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
  testID?: string;
  flat?: boolean;
}) {
  const content = <View style={[styles.card, flat ? styles.cardFlat : shadow.card, style]}>{children}</View>;
  if (onPress)
    return (
      <Pressable testID={testID} onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.92 }}>
        {content}
      </Pressable>
    );
  return <View testID={testID}>{content}</View>;
}

/* ---------------------------------------------------------------- Badge */
export function Badge({ label, color = colors.brand, bg = colors.brandTint, icon }: { label: string; color?: string; bg?: string; icon?: string }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon && <Ionicons name={icon as any} size={12} color={color} />}
      <Text style={[styles.badgeText, { color }]} maxFontSizeMultiplier={1.2}>{label}</Text>
    </View>
  );
}

/* ---------------------------------------------------------------- Field / Input */
export function Field({ label, children, hint, error }: { label?: string; children: React.ReactNode; hint?: string; error?: string }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label && <Text style={styles.fieldLabel}>{label}</Text>}
      {children}
      {error ? <Text style={styles.fieldError}>{error}</Text> : hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
    </View>
  );
}

export const Input = React.forwardRef<TextInput, TextInputProps & { leftIcon?: string }>(
  ({ leftIcon, style, ...props }, ref) => (
    <View style={[styles.inputWrap, leftIcon ? { paddingLeft: spacing.md } : null]}>
      {leftIcon && <Ionicons name={leftIcon as any} size={18} color={colors.textMuted} style={{ marginRight: spacing.sm }} />}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.textMuted}
        style={[styles.input, style]}
        {...props}
      />
    </View>
  ),
);
Input.displayName = "Input";

/* ---------------------------------------------------------------- Chip + ChipRow */
export function Chip({ label, active, onPress, icon, testID }: { label: string; active?: boolean; onPress?: () => void; icon?: string; testID?: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}>
      {icon && <Ionicons name={icon as any} size={14} color={active ? "#fff" : colors.textSecondary} />}
      <Text style={[styles.chipText, { color: active ? "#fff" : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
      style={{ flexGrow: 0 }}
    >
      {children}
    </ScrollView>
  );
}

/* ---------------------------------------------------------------- Segmented */
export function Segmented<T extends string>({ options, value, onChange, testID }: { options: { key: T; label: string }[]; value: T; onChange: (k: T) => void; testID?: string }) {
  return (
    <View style={styles.segment} testID={testID}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} style={[styles.segmentItem, active && styles.segmentItemActive]}>
            <Text style={[styles.segmentText, { color: active ? colors.brandDark : colors.textSecondary, fontFamily: active ? fonts.semibold : fonts.medium }]}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------------------------------------------------------- SectionTitle */
export function SectionTitle({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.sectionTitleText}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      )}
    </View>
  );
}

/* ---------------------------------------------------------------- IconCircle */
export function IconCircle({ name, color = colors.brand, bg = colors.brandTint, size = 44 }: { name: string; color?: string; bg?: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 3, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={name as any} size={size * 0.5} color={color} />
    </View>
  );
}

/* ---------------------------------------------------------------- Avatar */
export function Avatar({ name, size = 40, color = colors.brand }: { name?: string; size?: number; color?: string }) {
  const initials = (name || "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: "#fff", fontFamily: fonts.semibold, fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

/* ---------------------------------------------------------------- Stars */
export function Stars({ rating = 0, size = 14 }: { rating?: number; size?: number }) {
  return (
    <View style={{ flexDirection: "row", gap: 1 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons key={i} name={i <= Math.round(rating) ? "star" : "star-outline"} size={size} color={colors.star} />
      ))}
    </View>
  );
}

/* ---------------------------------------------------------------- ListRow */
export function ListRow({ icon, iconColor = colors.brand, iconBg = colors.brandTint, title, subtitle, right, onPress, testID }: { icon?: string; iconColor?: string; iconBg?: string; title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void; testID?: string }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={onPress ? title : undefined} style={({ pressed }) => [styles.listRow, pressed && onPress && { backgroundColor: colors.surfaceSubtle }]}>
      {icon && <IconCircle name={icon} color={iconColor} bg={iconBg} size={40} />}
      <View style={{ flex: 1 }}>
        <Text style={styles.listTitle} numberOfLines={2}>{title}</Text>
        {subtitle ? <Text style={styles.listSub} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right !== undefined ? right : onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textMuted} /> : null}
    </Pressable>
  );
}

/* ---------------------------------------------------------------- KPICard */
export function KPICard({ label, value, icon, color = colors.brand, bg = colors.brandTint, hint }: { label: string; value: string | number; icon: string; color?: string; bg?: string; hint?: string }) {
  return (
    <View style={[styles.kpi, shadow.soft]}>
      <IconCircle name={icon} color={color} bg={bg} size={36} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.kpiLabel} numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>
        <Text style={styles.kpiValue} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>{value}</Text>
        {hint ? <Text style={styles.kpiHint} numberOfLines={2}>{hint}</Text> : null}
      </View>
    </View>
  );
}

/* ---------------------------------------------------------------- EmptyState */
export function EmptyState({ icon = "cube-outline", title, subtitle, action, onAction }: { icon?: string; title: string; subtitle?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon as any} size={34} color={colors.brand} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      {subtitle ? <Text style={styles.emptySub}>{subtitle}</Text> : null}
      {action ? <View style={{ marginTop: spacing.lg, minWidth: 200 }}><Button title={action} onPress={onAction} icon="add" /></View> : null}
    </View>
  );
}

/* ---------------------------------------------------------------- Loader */
export function Loader({ label }: { label?: string }) {
  return (
    <View style={styles.loader}>
      <ActivityIndicator size="large" color={colors.brand} />
      {label ? <Text style={styles.loaderText}>{label}</Text> : null}
    </View>
  );
}

/* ---------------------------------------------------------------- Divider */
export const Divider = ({ style }: { style?: ViewStyle }) => <View style={[{ height: 1, backgroundColor: colors.divider }, style]} />;

/* ---------------------------------------------------------------- Stepper */
export function Stepper({ value, onChange, min = 0, max = 99, testID }: { value: number; onChange: (n: number) => void; min?: number; max?: number; testID?: string }) {
  return (
    <View style={styles.stepper} testID={testID}>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={styles.stepBtn} testID={testID ? `${testID}-minus` : undefined}>
        <Ionicons name="remove" size={18} color={colors.brandDark} />
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={styles.stepBtn} testID={testID ? `${testID}-plus` : undefined}>
        <Ionicons name="add" size={18} color={colors.brandDark} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  btnInner: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  btnText: { fontFamily: fonts.semibold },

  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md + 2 },
  cardFlat: { borderWidth: 1, borderColor: colors.border },

  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radius.pill, alignSelf: "flex-start" },
  badgeText: { fontFamily: fonts.semibold, fontSize: 12 },

  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.sm },
  fieldHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 5 },
  fieldError: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: 5 },

  inputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border },
  input: { flex: 1, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontFamily: fonts.medium, fontSize: 15, color: colors.text },

  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: spacing.md, height: 38, borderRadius: radius.pill, flexShrink: 0, borderWidth: 1.5 },
  chipIdle: { backgroundColor: colors.surface, borderColor: colors.border },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { fontFamily: fonts.semibold, fontSize: 13 },

  segment: { flexDirection: "row", backgroundColor: colors.surfaceSubtle, borderRadius: radius.md, padding: 4 },
  segmentItem: { flex: 1, paddingVertical: spacing.sm + 2, alignItems: "center", borderRadius: radius.sm },
  segmentItemActive: { backgroundColor: colors.surface, ...shadow.soft },
  segmentText: { fontSize: 13 },

  sectionTitle: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md },
  sectionTitleText: { fontFamily: fonts.heading, fontSize: fontSize.lg, color: colors.brandDark, flexShrink: 1 },
  sectionAction: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },

  listRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, minHeight: 48 },
  listTitle: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text, flexShrink: 1 },
  listSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },

  kpi: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.md + 2, minHeight: 72 },
  kpiValue: { fontFamily: fonts.display, fontSize: 22, color: colors.text, marginTop: 2 },
  kpiLabel: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  kpiHint: { fontFamily: fonts.medium, fontSize: 11, color: colors.textMuted, marginTop: 2 },

  empty: { alignItems: "center", justifyContent: "center", paddingVertical: spacing.xxxl, paddingHorizontal: spacing.xl },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  emptyTitle: { fontFamily: fonts.heading, fontSize: 17, color: colors.text, textAlign: "center" },
  emptySub: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, textAlign: "center", marginTop: spacing.sm, lineHeight: 20 },

  loader: { paddingVertical: spacing.xxxl, alignItems: "center", gap: spacing.md },
  loaderText: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary },

  stepper: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, alignSelf: "flex-start" },
  stepBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  stepValue: { fontFamily: fonts.semibold, fontSize: 16, color: colors.text, minWidth: 32, textAlign: "center" },
});
