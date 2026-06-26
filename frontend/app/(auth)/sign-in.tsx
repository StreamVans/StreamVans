import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";

import { Button, Field, Input, Logo } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { roleHome } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const DEMOS = [
  { label: "Customer", email: "customer@streamvans.com", password: "Customer123!" },
  { label: "Driver", email: "driver@streamvans.com", password: "Driver123!" },
  { label: "Admin", email: "admin@streamvans.com", password: "Admin123!" },
];

export default function SignIn() {
  const insets = useSafeAreaInsets();
  const { signIn } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e?: string, p?: string) => {
    const em = e ?? email;
    const pw = p ?? password;
    if (!em || !pw) return toast.show("Enter email and password", "error");
    setLoading(true);
    try {
      const s = await signIn(em.trim(), pw);
      toast.show(`Welcome back, ${s.user.name.split(" ")[0]}`, "success");
      router.replace(roleHome(s.user.role));
    } catch (err: any) {
      toast.show(err.message || "Sign in failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        contentContainerStyle={{ paddingTop: insets.top + spacing.xxl, paddingBottom: spacing.xxl, paddingHorizontal: spacing.lg }}
        keyboardShouldPersistTaps="handled"
      >
        <Logo size={28} />
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.sub}>Sign in to manage your bookings, jobs and account.</Text>

        <View style={{ marginTop: spacing.xl }}>
          <Field label="Email">
            <Input
              testID="signin-email"
              leftIcon="mail"
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </Field>
          <Field label="Password">
            <Input
              testID="signin-password"
              leftIcon="lock-closed"
              placeholder="Your password"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </Field>
          <Button title="Sign In" icon="log-in" loading={loading} onPress={() => submit()} testID="signin-submit" />
        </View>

        <View style={styles.demoBox}>
          <Text style={styles.demoTitle}>Quick demo sign-in</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {DEMOS.map((d) => (
              <Pressable key={d.label} style={styles.demoChip} onPress={() => submit(d.email, d.password)} testID={`demo-${d.label.toLowerCase()}`}>
                <Text style={styles.demoChipText}>{d.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <Pressable onPress={() => router.replace("/(auth)/sign-up")} style={{ marginTop: spacing.xl, alignSelf: "center" }} testID="goto-signup">
          <Text style={styles.link}>
            New to StreamVans? <Text style={{ color: colors.brand, fontFamily: fonts.semibold }}>Create an account</Text>
          </Text>
        </Pressable>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: spacing.xl, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 21 },
  demoBox: { marginTop: spacing.xxl, backgroundColor: colors.brandTint, borderRadius: radius.lg, padding: spacing.lg },
  demoTitle: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brandDark, marginBottom: spacing.md },
  demoChip: { flex: 1, backgroundColor: "#fff", paddingVertical: spacing.md, borderRadius: radius.md, alignItems: "center", borderWidth: 1, borderColor: colors.brandTintBorder },
  demoChipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand },
  link: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary },
});
