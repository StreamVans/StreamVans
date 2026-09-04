import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { router } from "expo-router";
import { ScreenHeader } from "@/src/components/Header";
import { Button, Card, Field, Input, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

export default function DriverAuth() {
  const { driverLogin, driverRegister } = useAuth();
  const toast = useToast();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [f, setF] = useState({
    name: "", email: "", phone: "", password: "",
    vehicleType: "", vehicleMakeModel: "", vehicleReg: "", coverageArea: "",
    servicesOffered: "", yearsExperience: "", about: "",
  });
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const submit = async () => {
    setLoading(true);
    try {
      if (mode === "login") {
        await driverLogin(f.email.trim(), f.password);
      } else {
        await driverRegister({
          name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), password: f.password,
          vehicleType: f.vehicleType, vehicleMakeModel: f.vehicleMakeModel, vehicleReg: f.vehicleReg,
          coverageArea: f.coverageArea, servicesOffered: f.servicesOffered,
          yearsExperience: f.yearsExperience, about: f.about,
        });
      }
      router.replace("/(driver)");
    } catch (e: any) {
      toast.show(e.message || "Something went wrong", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Driver" subtitle="Find jobs & get paid" back variant="driver" />
      <KeyboardAwareScrollView contentContainerStyle={{ padding: spacing.lg }} keyboardShouldPersistTaps="handled" bottomOffset={20}>
        <Card>
          <Segmented
            options={[{ key: "login", label: "Sign in" }, { key: "register", label: "Join as driver" }]}
            value={mode}
            onChange={(k) => setMode(k as any)}
            testID="drv-mode"
          />
          <View style={{ height: spacing.lg }} />
          {mode === "register" && (
            <>
              <Field label="Full name"><Input value={f.name} onChangeText={set("name")} placeholder="Mike Driver" leftIcon="person" testID="drv-name" /></Field>
              <Field label="Phone"><Input value={f.phone} onChangeText={set("phone")} placeholder="07700 900003" keyboardType="phone-pad" leftIcon="call" testID="drv-phone" /></Field>
            </>
          )}
          <Field label="Email"><Input value={f.email} onChangeText={set("email")} placeholder="you@email.com" autoCapitalize="none" keyboardType="email-address" leftIcon="mail" testID="drv-email" /></Field>
          <Field label="Password"><Input value={f.password} onChangeText={set("password")} placeholder="••••••••" secureTextEntry leftIcon="lock-closed" testID="drv-password" /></Field>
          {mode === "register" && (
            <>
              <Field label="Vehicle type"><Input value={f.vehicleType} onChangeText={set("vehicleType")} placeholder="Luton Van" leftIcon="cube" /></Field>
              <Field label="Make & model"><Input value={f.vehicleMakeModel} onChangeText={set("vehicleMakeModel")} placeholder="Ford Transit Luton" leftIcon="car" /></Field>
              <Field label="Registration"><Input value={f.vehicleReg} onChangeText={set("vehicleReg")} placeholder="SV12 ABC" autoCapitalize="characters" leftIcon="pricetag" /></Field>
              <Field label="Coverage area"><Input value={f.coverageArea} onChangeText={set("coverageArea")} placeholder="Dundee, Edinburgh" leftIcon="map" /></Field>
              <Field label="Services offered"><Input value={f.servicesOffered} onChangeText={set("servicesOffered")} placeholder="Removals, Logistics" leftIcon="briefcase" /></Field>
              <Field label="Years experience"><Input value={f.yearsExperience} onChangeText={set("yearsExperience")} placeholder="8" keyboardType="number-pad" leftIcon="time" /></Field>
            </>
          )}
          <Button title={mode === "login" ? "Sign in" : "Create driver account"} variant="driver" onPress={submit} loading={loading} icon="arrow-forward" testID="drv-submit" />
        </Card>
        {mode === "register" && <Text style={styles.note}>New drivers start as &ldquo;pending&rdquo;. Staff verify your documents before you can bid.</Text>}
        {mode === "login" && (
          <Text style={styles.demo} onPress={() => setF({ ...f, email: "review@streamvans.com", password: "Review123!" })}>
            Use review account
          </Text>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  demo: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent, textAlign: "center", marginTop: spacing.lg },
  note: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, textAlign: "center", marginTop: spacing.md, lineHeight: 18 },
});
