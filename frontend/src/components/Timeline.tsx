import React from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { colors, fonts, spacing } from "@/src/theme/theme";

const STEPS = [
  { key: "quoted", label: "Booking placed", icon: "pricetag" },
  { key: "deposit_paid", label: "Deposit paid — confirmed", icon: "card" },
  { key: "assigned", label: "Driver assigned", icon: "person" },
  { key: "en_route", label: "Driver en route", icon: "navigate" },
  { key: "completed", label: "Job completed", icon: "checkmark-done" },
];

const ORDER = ["quoted", "deposit_paid", "assigned", "en_route", "completed"];

export function Timeline({ status }: { status: string }) {
  if (status === "cancelled") {
    return (
      <View style={styles.cancelled}>
        <Ionicons name="close-circle" size={20} color={colors.error} />
        <Text style={styles.cancelledText}>This booking was cancelled.</Text>
      </View>
    );
  }
  const normalized = status === "open" || status === "pending" ? "quoted" : status;
  const current = Math.max(0, ORDER.indexOf(normalized));

  return (
    <View>
      {STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        const color = done ? colors.success : active ? colors.brand : colors.borderStrong;
        const isLast = i === STEPS.length - 1;
        return (
          <View key={step.key} style={styles.step}>
            <View style={styles.railCol}>
              <View style={[styles.dot, { backgroundColor: done || active ? color : colors.surface, borderColor: color }]}>
                <Ionicons name={(done ? "checkmark" : step.icon) as any} size={done ? 14 : 13} color={done || active ? "#fff" : colors.textMuted} />
              </View>
              {!isLast && <View style={[styles.rail, { backgroundColor: done ? colors.success : colors.border }]} />}
            </View>
            <View style={[styles.body, isLast && { paddingBottom: 0 }]}>
              <Text style={[styles.label, { color: done || active ? colors.text : colors.textMuted, fontFamily: active ? fonts.semibold : fonts.medium }]}>
                {step.label}
              </Text>
              {active ? <Text style={styles.now}>In progress</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexDirection: "row", gap: spacing.md },
  railCol: { alignItems: "center", width: 30 },
  dot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  rail: { width: 2.5, flex: 1, marginVertical: 2, borderRadius: 2, minHeight: 22 },
  body: { flex: 1, paddingBottom: spacing.lg, paddingTop: 4 },
  label: { fontSize: 15 },
  now: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand, marginTop: 2 },
  cancelled: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.errorTint, padding: spacing.md, borderRadius: 12 },
  cancelledText: { fontFamily: fonts.medium, fontSize: 14, color: colors.error },
});
