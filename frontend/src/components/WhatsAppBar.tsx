import React from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api/client";
import { COMPANY, WHATSAPP_MESSAGES } from "@/src/constants/company";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const open = (url: string) => Linking.openURL(url).catch(() => {});
const wa = (text: string) => open(`https://wa.me/${COMPANY.whatsapp}?text=${encodeURIComponent(text)}`);

// Logs the outbound WhatsApp intent into the StreamVans admin inbox (so it lands
// in the system, not just a personal phone) — only when the customer is signed in.
const logToInbox = (content: string, bookingId?: string) => {
  api("/support/message", { method: "POST", body: { channel: "whatsapp", content, booking_id: bookingId } }).catch(() => {});
};

const ACTIONS = (ref?: string, bookingId?: string) => [
  { key: "book", label: "Book on WhatsApp", icon: "logo-whatsapp", color: "#25D366", onPress: () => { wa(WHATSAPP_MESSAGES.book); logToInbox(WHATSAPP_MESSAGES.book, bookingId); } },
  { key: "photos", label: "Send item photos", icon: "images", color: colors.brand, onPress: () => { wa(WHATSAPP_MESSAGES.photos); logToInbox(WHATSAPP_MESSAGES.photos, bookingId); } },
  { key: "urgent", label: "Ask for urgent quote", icon: "flash", color: colors.accent, onPress: () => { wa(WHATSAPP_MESSAGES.urgent); logToInbox(WHATSAPP_MESSAGES.urgent, bookingId); } },
  { key: "track", label: "Track my booking", icon: "navigate", color: colors.success, onPress: () => { wa(WHATSAPP_MESSAGES.track(ref)); logToInbox(WHATSAPP_MESSAGES.track(ref), bookingId); } },
];

export function WhatsAppActions({ reference, bookingId }: { reference?: string; bookingId?: string }) {
  return (
    <View style={styles.grid}>
      {ACTIONS(reference, bookingId).map((a) => (
        <Pressable key={a.key} onPress={a.onPress} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.9 }]} testID={`wa-${a.key}`}>
          <View style={[styles.tileIcon, { backgroundColor: a.color + "1A" }]}>
            <Ionicons name={a.icon as any} size={20} color={a.color} />
          </View>
          <Text style={styles.tileLabel}>{a.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ContactRow() {
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <Pressable style={[styles.contactBtn, { backgroundColor: "#25D366" }]} onPress={() => wa(WHATSAPP_MESSAGES.urgent)} testID="contact-whatsapp">
        <Ionicons name="logo-whatsapp" size={18} color="#fff" />
        <Text style={styles.contactText}>WhatsApp</Text>
      </Pressable>
      <Pressable style={[styles.contactBtn, { backgroundColor: colors.brand }]} onPress={() => open(`tel:${COMPANY.phoneDial}`)} testID="contact-call">
        <Ionicons name="call" size={18} color="#fff" />
        <Text style={styles.contactText}>Call</Text>
      </Pressable>
      <Pressable style={[styles.contactBtn, { backgroundColor: colors.brandDark }]} onPress={() => open(`mailto:${COMPANY.email}`)} testID="contact-email">
        <Ionicons name="mail" size={18} color="#fff" />
        <Text style={styles.contactText}>Email</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tile: { width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md },
  tileIcon: { width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  tileLabel: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text, flex: 1 },
  contactBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.md, borderRadius: radius.md },
  contactText: { fontFamily: fonts.semibold, fontSize: 14, color: "#fff" },
});
