import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Field, Input } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function StaffLogin() {
  const { staffLogin } = useAuth();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const submit = async () => {
    setLoading(true);
    try {
      await staffLogin(email.trim(), password);
      router.replace("/(admin)");
    } catch (e: any) {
      toast.show(e.message || "Invalid credentials", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Staff / Admin" subtitle="Operations dashboard" back />
      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled" bottomOffset={20}>
        <Card>
          <Field label="Email"><Input value={email} onChangeText={setEmail} placeholder="admin@streamvans.com" autoCapitalize="none" keyboardType="email-address" leftIcon="mail" testID="staff-email" /></Field>
          <Field label="Password"><Input value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry leftIcon="lock-closed" testID="staff-password" /></Field>
          <Button title="Sign in" variant="secondary" onPress={submit} loading={loading} icon="arrow-forward" testID="staff-submit" />
        </Card>
        <Text style={styles.demo} onPress={() => { setEmail("admin@streamvans.com"); setPassword("StreamVans2026!"); }}>
          Use demo staff account
        </Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, textAlign: "center", marginTop: spacing.lg },
});
