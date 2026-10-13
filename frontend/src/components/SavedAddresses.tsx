import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Button, Card, Field, Input } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { addSavedAddress, deleteSavedAddress, getSavedAddresses } from "@/src/api/client";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Horizontal quick-pick chips of the customer's saved addresses.
 *  Renders nothing when the customer has none saved. */
export function AddressPicker({ onPick, testID }: { onPick: (address: string) => void; testID?: string }) {
  const [items, setItems] = useState<any[]>([]);
  useFocusEffect(useCallback(() => {
    getSavedAddresses().then(setItems).catch(() => {});
  }, []));
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        {items.map((a) => (
          <Pressable key={a.id} onPress={() => onPick(a.address)} style={styles.chip} testID={testID ? `${testID}-${a.id}` : undefined}>
            <Ionicons name="bookmark" size={11} color={colors.brand} />
            <Text style={styles.chipText}>{a.label}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

/** Account-screen manager: list, add and remove saved addresses (max 10). */
export function SavedAddressesCard() {
  const toast = useToast();
  const [items, setItems] = useState<any[]>([]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getSavedAddresses().then(setItems).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const add = async () => {
    if (!address.trim()) return toast.show("Enter an address", "error");
    setBusy(true);
    try {
      await addSavedAddress(label || "Address", address);
      setLabel(""); setAddress(""); setAdding(false);
      toast.show("Address saved", "success");
      load();
    } catch (e: any) { toast.show(e.message, "error"); }
    finally { setBusy(false); }
  };

  const remove = async (id: string) => {
    try { await deleteSavedAddress(id); load(); } catch (e: any) { toast.show(e.message, "error"); }
  };

  return (
    <Card>
      <Text style={styles.title}>Saved addresses</Text>
      <Text style={styles.sub}>Quick-fill pickup & drop-off when booking or posting a job.</Text>
      {items.map((a) => (
        <View key={a.id} style={styles.row}>
          <Ionicons name="bookmark" size={16} color={colors.brand} />
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>{a.label}</Text>
            <Text style={styles.addr} numberOfLines={1}>{a.address}</Text>
          </View>
          <Pressable onPress={() => remove(a.id)} hitSlop={8} testID={`remove-addr-${a.id}`}>
            <Ionicons name="trash-outline" size={18} color={colors.error} />
          </Pressable>
        </View>
      ))}
      {items.length === 0 && <Text style={styles.empty}>No saved addresses yet.</Text>}
      {adding ? (
        <View style={{ marginTop: spacing.md }}>
          <Field label="Label"><Input value={label} onChangeText={setLabel} placeholder="Home, Office, Mum's…" leftIcon="pricetag" testID="addr-label" /></Field>
          <Field label="Address"><Input value={address} onChangeText={setAddress} placeholder="12 Oak Lane, Dundee DD1 2AB" leftIcon="location" testID="addr-input" /></Field>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button small title="Save address" icon="checkmark" variant="success" onPress={add} loading={busy} style={{ flex: 1 }} testID="save-addr" />
            <Button small title="Cancel" variant="ghost" onPress={() => setAdding(false)} />
          </View>
        </View>
      ) : (
        <Button small title="Add address" icon="add" variant="outline" onPress={() => setAdding(true)} style={{ marginTop: spacing.md }} testID="add-addr" />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.brandTint, borderWidth: 1, borderColor: colors.brandTintBorder, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  chipText: { fontFamily: fonts.medium, fontSize: 12, color: colors.brand },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  addr: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  empty: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, paddingVertical: spacing.sm },
});
