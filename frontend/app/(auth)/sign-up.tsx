import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { Button, Field, Input, Logo, Segmented } from "@/src/components/ui";
import { useAuth } from "@/src/context/AuthContext";
import { roleHome } from "@/src/api/client";
import { useToast } from "@/src/components/Toast";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

export default function SignUp() {
  const insets = useSafeAreaInsets();
  const { signUp } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState<"customer" | "driver">("customer");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!name || !email || !password) return toast.show("Please fill name, email and password", "error");
    if (password.length < 6) return toast.show("Password must be at least 6 characters", "error");
    setLoading(true);
    try {
      const s = await signUp({ name: name.trim(), email: email.trim(), password, role, phone, address });
      toast.show("Account created — welcome to StreamVans!", "success");
      router.replace(roleHome(s.user.role));
    } catch (err: any) {
      toast.show(err.message || "Could not create account", "error");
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
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.sub}>Join StreamVans as a customer or a partner driver.</Text>

        <View style={{ marginTop: spacing.xl, marginBottom: spacing.lg }}>
          <Segmented
            testID="role-segment"
            value={role}
            onChange={(k) => setRole(k)}
            options={[
              { key: "customer", label: "I'm a Customer" },
              { key: "driver", label: "I'm a Driver" },
            ]}
          />
        </View>

        <View style={styles.roleHint}>
          <Ionicons name={role === "driver" ? "car-sport" : "cube"} size={16} color={role === "driver" ? colors.accent : colors.brand} />
          <Text style={styles.roleHintText}>
            {role === "driver"
              ? "Free to join. Upload documents to get verified, then bid for jobs and keep 95% of every completed job."
              : "Book removals, logistics, van hire & more. Get instant quotes and track your jobs."}
          </Text>
        </View>

        <Field label="Full name">
          <Input testID="signup-name" leftIcon="person" placeholder="Your name" value={name} onChangeText={setName} />
        </Field>
        <Field label="Email">
          <Input testID="signup-email" leftIcon="mail" placeholder="you@example.com" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        </Field>
        <Field label="Phone (optional)">
          <Input testID="signup-phone" leftIcon="call" placeholder="07…" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />
        </Field>
        {role === "customer" && (
          <Field label="Address (optional)">
            <Input testID="signup-address" leftIcon="location" placeholder="Street, city" value={address} onChangeText={setAddress} />
          </Field>
        )}
        <Field label="Password" hint="At least 6 characters">
          <Input testID="signup-password" leftIcon="lock-closed" placeholder="Create a password" secureTextEntry value={password} onChangeText={setPassword} />
        </Field>

        <Button title="Create Account" icon="checkmark" loading={loading} onPress={submit} testID="signup-submit" />

        <Pressable onPress={() => router.replace("/(auth)/sign-in")} style={{ marginTop: spacing.lg, alignSelf: "center" }} testID="goto-signin">
          <Text style={styles.link}>
            Already have an account? <Text style={{ color: colors.brand, fontFamily: fonts.semibold }}>Sign in</Text>
          </Text>
        </Pressable>

        <Text style={styles.note}>Staff/admin accounts are created internally by {COMPANY.name}.</Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.text, marginTop: spacing.xl, letterSpacing: -0.5 },
  sub: { fontFamily: fonts.regular, fontSize: 15, color: colors.textSecondary, marginTop: spacing.sm },
  roleHint: { flexDirection: "row", gap: spacing.sm, backgroundColor: colors.surfaceSubtle, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.lg },
  roleHintText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  link: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.lg },
});
