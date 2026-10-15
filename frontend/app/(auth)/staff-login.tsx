import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Field, Input, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Mode = "admin" | "depot";

/** Staff sign-in: Admin / operations dashboard, or the restricted Parcel Receiving (depot) role. */
export default function StaffLogin() {
  const { staffLogin, depotLogin } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("admin");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = async () => {
    setLoading(true);
    try {
      if (mode === "depot") {
        await depotLogin(email.trim(), password);
        router.replace("/(depot)" as any);
      } else {
        await staffLogin(email.trim(), password);
        router.replace("/(admin)");
      }
    } catch (e: any) {
      toast.show(e.message || "Invalid credentials", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Staff sign in" subtitle={mode === "depot" ? "Parcel receiving · depot scanning" : "Operations dashboard"} back />
      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled" bottomOffset={20}>
        <Segmented<Mode> options={[{ key: "admin", label: "Admin / operations" }, { key: "depot", label: "Parcel receiving" }]} value={mode} onChange={setMode} testID="staff-mode" />
        <Card style={{ marginTop: spacing.md }}>
          <Field label="Email"><Input value={email} onChangeText={setEmail} placeholder={mode === "depot" ? "you@streamvans.com" : "admin@streamvans.com"} autoCapitalize="none" keyboardType="email-address" leftIcon="mail" testID="staff-email" /></Field>
          <Field label="Password"><Input value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry leftIcon="lock-closed" testID="staff-password" /></Field>
          <Button title="Sign in" variant={mode === "depot" ? "primary" : "secondary"} onPress={submit} loading={loading} icon="arrow-forward" testID="staff-submit" />
          {mode === "depot" ? <Text style={styles.hint}>Receiving accounts are created by your administrator. Ask your manager if you don&rsquo;t have one.</Text> : null}
        </Card>
        <Text style={styles.demo} onPress={() => { setEmail(mode === "depot" ? "depot@streamvans.com" : "review@streamvans.com"); setPassword(mode === "depot" ? "Depot123!" : "Review123!"); }} testID="staff-demo">
          Use review account
        </Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, textAlign: "center", marginTop: spacing.lg },
  hint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: spacing.md, lineHeight: 17 },
});
