import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Button, Card } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { colors, fonts, spacing } from "@/src/theme/theme";

/** Apple 5.1.1(v): in-app account deletion with a two-step inline confirm
 *  (works on web too, where Alert.alert is a no-op). */
export function DeleteAccountCard({ onDelete }: { onDelete: () => Promise<any> }) {
  const toast = useToast();
  const { signOut } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const doDelete = async () => {
    setBusy(true);
    try {
      await onDelete();
      await signOut();
      toast.show("Your account has been deleted", "success");
      router.replace("/(auth)/welcome");
    } catch (e: any) {
      toast.show(e.message || "Could not delete account", "error");
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <Card>
      <Text style={styles.title}>Delete account</Text>
      <Text style={styles.body}>
        Permanently removes your account and personal details. Past jobs are kept for business records but anonymised. This cannot be undone.
      </Text>
      {!confirming ? (
        <Button title="Delete my account" variant="outline" icon="trash" onPress={() => setConfirming(true)} testID="delete-account" />
      ) : (
        <View style={{ gap: spacing.sm }}>
          <Text style={styles.warn}>Are you sure? This is permanent.</Text>
          <Button title="Yes, permanently delete" variant="danger" icon="trash" onPress={doDelete} loading={busy} testID="confirm-delete-account" />
          <Button title="Keep my account" variant="ghost" onPress={() => setConfirming(false)} />
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.error },
  body: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: spacing.md, lineHeight: 17 },
  warn: { fontFamily: fonts.semibold, fontSize: 13, color: colors.error },
});
