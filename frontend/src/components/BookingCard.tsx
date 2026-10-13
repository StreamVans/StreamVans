import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Card } from "@/src/components/ui";
import { statusMeta, serviceLabel, gbp, formatDateShort, vehicleLabel } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

export function BookingCard({ booking, onPress, party }: { booking: any; onPress?: () => void; party?: "driver" | "customer" }) {
  const sm = statusMeta(booking.status);
  return (
    <Card onPress={onPress} flat style={{ marginBottom: spacing.md }} testID={`booking-card-${booking.id}`}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.service}>{serviceLabel(booking.service)}</Text>
          <Text style={styles.ref}>{booking.reference}</Text>
        </View>
        <View style={[styles.badge, { backgroundColor: sm.bg }]}>
          <Ionicons name={sm.icon as any} size={12} color={sm.color} />
          <Text style={[styles.badgeText, { color: sm.color }]}>{sm.label}</Text>
        </View>
      </View>

      <View style={styles.route}>
        <View style={styles.routeCol}>
          <View style={[styles.dot, { backgroundColor: colors.brand }]} />
          <Text style={styles.routeText} numberOfLines={1}>{booking.pickup_postcode || booking.pickup}</Text>
        </View>
        <Ionicons name="arrow-forward" size={14} color={colors.textMuted} />
        <View style={styles.routeCol}>
          <View style={[styles.dot, { backgroundColor: colors.accent }]} />
          <Text style={styles.routeText} numberOfLines={1}>{booking.dropoff_postcode || booking.dropoff}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.metaRow}>
          <Ionicons name="calendar" size={13} color={colors.textMuted} />
          <Text style={styles.meta}>{formatDateShort(booking.date)} · {booking.time_slot}</Text>
        </View>
        <Text style={styles.amount}>
          {booking.type === "marketplace" && booking.status === "open" ? `Budget ${gbp(booking.budget)}` : gbp(booking.quote_amount)}
        </Text>
      </View>

      {party === "driver" && booking.customer_name ? (
        <Text style={styles.party}>Customer: {booking.customer_name}</Text>
      ) : null}
      {party === "customer" && booking.driver_name ? (
        <Text style={styles.party}>Driver: {booking.driver_name}</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  service: { fontFamily: fonts.heading, fontSize: 16, color: colors.text },
  ref: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, marginTop: 2 },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radius.pill },
  badgeText: { fontFamily: fonts.semibold, fontSize: 11 },
  route: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.md },
  routeCol: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  routeText: { fontFamily: fonts.medium, fontSize: 13, color: colors.textSecondary, flex: 1 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  meta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  amount: { fontFamily: fonts.display, fontSize: 16, color: colors.text },
  party: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand, marginTop: spacing.sm },
});
