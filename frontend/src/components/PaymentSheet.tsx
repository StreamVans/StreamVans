import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Sheet } from "@/src/components/Sheet";
import { Button, Field, Input } from "@/src/components/ui";
import { gbp } from "@/src/utils/format";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

// Mocked payment sheet — Stripe-style UI, NO real charge.
export function PaymentSheet({
  visible,
  onClose,
  amount,
  title = "Pay deposit",
  subtitle,
  onPay,
}: {
  visible: boolean;
  onClose: () => void;
  amount: number;
  title?: string;
  subtitle?: string;
  onPay: () => Promise<void>;
}) {
  const [name, setName] = useState("J. Carter");
  const [card, setCard] = useState("4242 4242 4242 4242");
  const [exp, setExp] = useState("12/27");
  const [cvc, setCvc] = useState("123");
  const [loading, setLoading] = useState(false);

  const pay = async () => {
    setLoading(true);
    try {
      await onPay();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={title} testID="payment-sheet">
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

      <View style={styles.amountBox}>
        <Text style={styles.amountLabel}>Amount due now</Text>
        <Text style={styles.amount}>{gbp(amount)}</Text>
      </View>

      <Field label="Name on card">
        <Input value={name} onChangeText={setName} testID="pay-name" leftIcon="person" />
      </Field>
      <Field label="Card number">
        <Input value={card} onChangeText={setCard} keyboardType="number-pad" testID="pay-card" leftIcon="card" />
      </Field>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label="Expiry">
            <Input value={exp} onChangeText={setExp} placeholder="MM/YY" testID="pay-exp" />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="CVC">
            <Input value={cvc} onChangeText={setCvc} keyboardType="number-pad" testID="pay-cvc" />
          </Field>
        </View>
      </View>

      <Button title={`Pay ${gbp(amount)}`} icon="lock-closed" loading={loading} onPress={pay} variant="success" testID="pay-submit" />

      <View style={styles.secure}>
        <Ionicons name="information-circle" size={14} color={colors.textMuted} />
        <Text style={styles.secureText}>Demo payment — no real charge is made. Funds held securely until job completion.</Text>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  subtitle: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, marginBottom: spacing.md },
  amountBox: { backgroundColor: colors.successTint, borderRadius: radius.md, padding: spacing.lg, alignItems: "center", marginBottom: spacing.lg },
  amountLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.success },
  amount: { fontFamily: fonts.display, fontSize: 30, color: colors.success, marginTop: 4 },
  secure: { flexDirection: "row", gap: 6, marginTop: spacing.md, alignItems: "flex-start" },
  secureText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, lineHeight: 17 },
});
