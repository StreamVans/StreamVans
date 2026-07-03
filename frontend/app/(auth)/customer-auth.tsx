import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Field, Input, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function CustomerAuth() {
  const { customerLogin, customerRegister } = useAuth();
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
      router.replace("/(customer)");
    } catch (e: any) {
      toast.show(e.message || "Something went wrong", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Customer" subtitle="Book vans, movers & couriers" back />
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
          <Text style={styles.demo} onPress={() => setF({ ...f, email: "customer@streamvans.com", password: "Customer123!" })}>
            Use demo customer account
          </Text>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, textAlign: "center", marginTop: spacing.lg },
});
