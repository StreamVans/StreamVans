import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, EmptyState, Field, Input, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { adminMessageResend, adminMessageTest, adminMessages } from "@/src/api/client";
import { fmtDateTime } from "@/src/utils/courier";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const STATUS_META: Record<string, { color: string; bg: string; icon: string }> = {
  delivered: { color: colors.success, bg: colors.successTint, icon: "checkmark-done" },
  read: { color: colors.success, bg: colors.successTint, icon: "checkmark-done" },
  sent: { color: colors.brand, bg: colors.brandTint, icon: "checkmark" },
  queued: { color: colors.brand, bg: colors.brandTint, icon: "time" },
  accepted: { color: colors.brand, bg: colors.brandTint, icon: "time" },
  sending: { color: colors.brand, bg: colors.brandTint, icon: "time" },
  failed: { color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  undelivered: { color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  skipped: { color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "remove-circle" },
};
const FILTERS = [["", "All"], ["failed,undelivered,skipped", "Failed"], ["delivered,read", "Delivered"], ["sent,queued,accepted,sending", "In flight"]];

/** Admin → More → Messages log: every SMS / WhatsApp sent by the platform, with delivery status and a test sender. */
export default function MessagesLog() {
  const toast = useToast();
  const [data, setData] = useState<any | null>(null);
  const [status, setStatus] = useState("");
  const [channel, setChannel] = useState("");
  const [q, setQ] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [test, setTest] = useState({ to: "", body: "Test message from the StreamVans app.", channel: "auto" });
  const [busy, setBusy] = useState("");

  const load = useCallback(() => { adminMessages({ status, channel, q }).then(setData).catch(() => setData((d: any) => d || { items: [], summary: {} })); }, [status, channel, q]);
  usePolling(load, 20000);

  const sendTest = async () => {
    setBusy("test");
    try {
      const r = await adminMessageTest(test.to, test.body, test.channel);
      toast.show(r.status === "failed" ? `Failed: ${r.error}` : `Sent via ${r.channel} (${r.status})`, r.status === "failed" ? "error" : "success");
      if (r.status !== "failed") setTestOpen(false);
      load();
    } catch (e: any) { toast.show(e.message || "Could not send", "error"); }
    finally { setBusy(""); }
  };
  const resend = async (id: string) => {
    setBusy(id);
    try { const r = await adminMessageResend(id); toast.show(r.status === "failed" ? `Failed again: ${r.error}` : `Re-sent via ${r.channel}`, r.status === "failed" ? "error" : "success"); load(); }
    catch (e: any) { toast.show(e.message, "error"); } finally { setBusy(""); }
  };

  if (!data) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Messages log" back onBack={() => router.back()} /><Loader /></View>;
  const s = data.summary || {};
  const counts = s.counts || {};
  const failed = (counts.failed || 0) + (counts.undelivered || 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Messages log" subtitle="SMS & WhatsApp via Twilio" back onBack={() => router.back()} right={<Pressable onPress={() => setTestOpen(true)} hitSlop={8} testID="msg-test-open"><Ionicons name="paper-plane" size={22} color="#FFFFFF" /></Pressable>} />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        <Card style={{ marginBottom: spacing.md }} testID="msg-summary">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <Badge label={s.configured ? "Twilio connected" : "Twilio not configured"} color={s.configured ? colors.success : colors.error} bg={s.configured ? colors.successTint : colors.errorTint} icon={s.configured ? "checkmark-circle" : "alert-circle"} />
            {s.balance !== undefined ? <Badge label={`Balance ${s.currency === "GBP" ? "£" : s.currency + " "}${s.balance}`} color={colors.textSecondary} bg={colors.surfaceSubtle} icon="wallet" /> : null}
          </View>
          <Text style={styles.sub}>SMS from {s.smsFrom || "—"}{s.whatsappFrom ? ` · WhatsApp ${s.whatsappFrom.replace("whatsapp:", "")}` : ""}</Text>
          <Text style={styles.sub}>{s.total || 0} message(s) logged · {counts.delivered || 0} delivered · {failed} failed · {counts.skipped || 0} skipped</Text>
          {s.error ? <Text style={[styles.sub, { color: colors.error }]}>{s.error}</Text> : null}
          <Text style={styles.hint}>Sends WhatsApp first and falls back to SMS automatically. Triggers: parcel out-for-delivery/delivered/failed, booking received/confirmed/cancelled/paid, day-before reminders, driver assigned, job status, route assigned, bid won, job reactivated.</Text>
        </Card>

        <Input value={q} onChangeText={setQ} placeholder="Search number, text or reference" leftIcon="search" testID="msg-search" />
        <ChipRow>
          {FILTERS.map(([k, l]) => <Chip key={k || "all"} label={l} active={status === k} onPress={() => setStatus(k)} testID={`msg-filter-${l.toLowerCase().replace(" ", "-")}`} />)}
          <Chip label="SMS" icon="chatbox" active={channel === "sms"} onPress={() => setChannel(channel === "sms" ? "" : "sms")} testID="msg-filter-sms" />
          <Chip label="WhatsApp" icon="logo-whatsapp" active={channel === "whatsapp"} onPress={() => setChannel(channel === "whatsapp" ? "" : "whatsapp")} testID="msg-filter-whatsapp" />
        </ChipRow>

        {data.items.length === 0 ? <EmptyState icon="chatbox-ellipses-outline" title="No messages yet" subtitle="Messages appear here as bookings, parcels and routes trigger them. Use the paper-plane icon to send a test." action="Send a test" onAction={() => setTestOpen(true)} /> : data.items.map((m: any) => {
          const sm = STATUS_META[m.status] || STATUS_META.queued;
          return (
            <Card key={m.id} style={{ marginBottom: spacing.sm }} testID={`msg-${m.id}`}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
                <Ionicons name={m.channel === "whatsapp" ? "logo-whatsapp" : "chatbox"} size={16} color={m.channel === "whatsapp" ? colors.success : colors.brand} />
                <Text style={styles.to}>{m.to || m.toRaw || "—"}</Text>
                <Badge label={m.status} color={sm.color} bg={sm.bg} icon={sm.icon} />
                <Badge label={m.kindLabel || m.kind} color={colors.textSecondary} bg={colors.surfaceSubtle} />
              </View>
              <Text style={styles.body} numberOfLines={3}>{m.body}</Text>
              <Text style={styles.sub}>{fmtDateTime(m.at)} · {m.audience}{m.ref?.id ? ` · ${m.ref.id}` : ""}{m.ref?.barcode ? ` · ${m.ref.barcode}` : ""}{m.attempts?.length > 1 ? ` · ${m.attempts.length} attempts` : ""}</Text>
              {m.error ? <Text style={styles.error}>{m.error}</Text> : null}
              {["failed", "undelivered"].includes(m.status) ? <Button small full={false} title="Resend" icon="refresh" variant="outline" onPress={() => resend(m.id)} loading={busy === m.id} style={{ marginTop: spacing.sm }} testID={`msg-resend-${m.id}`} /> : null}
            </Card>
          );
        })}
      </ScrollView>

      <Sheet visible={testOpen} onClose={() => setTestOpen(false)} title="Send a test message" testID="msg-test-sheet">
        <Field label="To (UK mobile)"><Input value={test.to} onChangeText={(v) => setTest({ ...test, to: v })} placeholder="07555 707685" keyboardType="phone-pad" testID="msg-test-to" /></Field>
        <Field label="Channel">
          <ChipRow>
            {[["auto", "Auto (WhatsApp → SMS)"], ["sms", "SMS"], ["whatsapp", "WhatsApp"]].map(([k, l]) => <Chip key={k} label={l} active={test.channel === k} onPress={() => setTest({ ...test, channel: k })} testID={`msg-test-${k}`} />)}
          </ChipRow>
        </Field>
        <Field label="Message"><Input value={test.body} onChangeText={(v) => setTest({ ...test, body: v })} multiline style={{ height: 80, textAlignVertical: "top" }} testID="msg-test-body" /></Field>
        <Button title="Send test" icon="paper-plane" onPress={sendTest} loading={busy === "test"} testID="msg-test-send" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 4 },
  hint: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 15 },
  to: { fontFamily: fonts.heading, fontSize: 14, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: 6, lineHeight: 18, backgroundColor: colors.bg, borderRadius: radius.sm, padding: spacing.sm },
  error: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: 4 },
});
