import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Field, Input, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function CustomerAuth() {
  const { customerLogin, customerRegister } = useAuth();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const toast = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [f, setF] = useState({ name: "", email: "", phone: "", password: "", address: "" });
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    setLoading(true);
    try {
      if (mode === "login") {
        await customerLogin(f.email.trim(), f.password);
      } else {
        await customerRegister({
          name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(),
          password: f.password, address: f.address.trim(),
        });
      }
      // "Get a quote" on the welcome page lands straight in the booking flow after sign-in.
      router.replace(next === "quote" ? "/(customer)/book" : "/(customer)");
    } catch (e: any) {
      toast.show(e.message || "Something went wrong", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Customer" subtitle={next === "quote" ? "Sign in to get your quote" : "Removals, single items & business deliveries"} back />
      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled" bottomOffset={20}>
        <Card>
          <Segmented
            options={[{ key: "login", label: "Sign in" }, { key: "register", label: "Create account" }]}
            value={mode}
            onChange={(k) => setMode(k as any)}
            testID="cust-mode"
          />
          <View style={{ height: spacing.lg }} />
          {mode === "register" && (
            <>
              <Field label="Full name"><Input value={f.name} onChangeText={set("name")} placeholder="James Carter" leftIcon="person" testID="cust-name" /></Field>
              <Field label="Phone"><Input value={f.phone} onChangeText={set("phone")} placeholder="07700 900002" keyboardType="phone-pad" leftIcon="call" testID="cust-phone" /></Field>
            </>
          )}
          <Field label="Email"><Input value={f.email} onChangeText={set("email")} placeholder="you@email.com" autoCapitalize="none" keyboardType="email-address" leftIcon="mail" testID="cust-email" /></Field>
          <Field label="Password"><Input value={f.password} onChangeText={set("password")} placeholder="••••••••" secureTextEntry leftIcon="lock-closed" testID="cust-password" /></Field>
          {mode === "register" && (
            <Field label="Address (optional)"><Input value={f.address} onChangeText={set("address")} placeholder="12 Oak Lane, Dundee" leftIcon="location" testID="cust-address" /></Field>
          )}
          <Button title={mode === "login" ? "Sign in" : "Create account"} onPress={submit} loading={loading} icon="arrow-forward" testID="cust-submit" />
        </Card>

        {mode === "login" && (
          <Text style={styles.demo} onPress={() => setF({ ...f, email: "review@streamvans.com", password: "Review123!" })}>
            Use review account
          </Text>
        )}
        {mode === "register" && (
          <Text style={styles.consent}>
            By creating an account you agree to our{" "}
            <Text style={styles.consentLink} onPress={() => router.push("/legal/terms" as any)} testID="cust-terms">Terms & Conditions</Text> and{" "}
            <Text style={styles.consentLink} onPress={() => router.push("/legal/privacy" as any)} testID="cust-privacy">Privacy Policy</Text>.
          </Text>
        )}
        <Text style={styles.staff} onPress={() => router.push("/(auth)/staff-login")} accessibilityRole="link" testID="cust-staff">Staff sign in</Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, textAlign: "center", marginTop: spacing.lg },
  consent: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, textAlign: "center", marginTop: spacing.md, lineHeight: 18 },
  consentLink: { fontFamily: fonts.semibold, color: colors.brand },
  staff: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted, textAlign: "center", marginTop: spacing.xl, paddingVertical: spacing.sm },
});
