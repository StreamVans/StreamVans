import { useCallback, useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Sheet } from "@/src/components/Sheet";
import { Badge, Button, Card, Chip, EmptyState, Field, Input, Loader, Segmented } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { COMPANY } from "@/src/constants/company";
import { timeAgo } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const CHANNEL: Record<string, { icon: string; color: string }> = {
  whatsapp: { icon: "logo-whatsapp", color: "#25D366" },
  sms: { icon: "chatbox", color: colors.brand },
  email: { icon: "mail", color: colors.accent },
};

export default function AdminInbox() {
  const toast = useToast();
  const [tab, setTab] = useState<"support" | "calendar">("support");
  const [messages, setMessages] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyOpen, setReplyOpen] = useState(false);
  const [channel, setChannel] = useState("whatsapp");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, e] = await Promise.all([api("/admin/support"), api("/admin/calendar")]);
      setMessages(m || []);
      setEvents(e || []);
    } catch (err: any) {
      toast.show(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const sendReply = async () => {
    if (!text) return toast.show("Type a message", "error");
    setBusy(true);
    try {
      await api("/admin/support/reply", { method: "POST", body: { channel, content: text } });
      toast.show("Reply sent", "success");
      setReplyOpen(false);
      setText("");
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Inbox"
        subtitle="Unified messages & calendar"
        right={tab === "support" ? <Button title="Reply" icon="send" small full={false} onPress={() => setReplyOpen(true)} testID="open-reply" /> : undefined}
      />
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <Segmented value={tab} onChange={setTab} options={[{ key: "support", label: "Messages" }, { key: "calendar", label: "Calendar" }]} testID="inbox-tabs" />
      </View>

      {loading ? (
        <Loader />
      ) : tab === "support" ? (
        <FlatList
          data={messages}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          renderItem={({ item }) => {
            const c = CHANNEL[item.channel] || CHANNEL.email;
            return (
              <Card flat style={{ marginBottom: spacing.sm }} testID={`msg-${item.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: 6 }}>
                  <Ionicons name={c.icon as any} size={16} color={c.color} />
                  <Text style={styles.msgName}>{item.name}</Text>
                  <Badge label={item.direction === "inbound" ? "Incoming" : "Sent"} color={item.direction === "inbound" ? colors.brand : colors.textSecondary} bg={item.direction === "inbound" ? colors.brandTint : colors.surfaceSubtle} />
                  <Text style={styles.msgTime}>{timeAgo(item.created_at)}</Text>
                </View>
                <Text style={styles.msgContent}>{item.content}</Text>
              </Card>
            );
          }}
          ListEmptyComponent={<EmptyState icon="chatbubbles-outline" title="No messages" subtitle="WhatsApp, SMS and email messages land here." />}
        />
      ) : (
        <FlatList
          data={events}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl }}
          ListHeaderComponent={
            <Card flat style={{ marginBottom: spacing.md, backgroundColor: colors.brandTint }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Ionicons name="calendar" size={18} color={colors.brand} />
                <Text style={styles.calIntro}>Confirmed bookings sync to {COMPANY.email}</Text>
              </View>
            </Card>
          }
          renderItem={({ item }) => (
            <Card flat style={{ marginBottom: spacing.sm }} testID={`event-${item.id}`}>
              <Text style={styles.evtTitle}>{item.title}</Text>
              <Text style={styles.evtMeta}><Ionicons name="time" size={12} color={colors.textMuted} /> {item.start}</Text>
              <Text style={styles.evtMeta}><Ionicons name="location" size={12} color={colors.textMuted} /> {item.location}</Text>
              <Text style={styles.evtDesc} numberOfLines={3}>{item.description}</Text>
            </Card>
          )}
          ListEmptyComponent={<EmptyState icon="calendar-outline" title="No events" subtitle="Confirmed bookings appear here automatically." />}
        />
      )}

      <Sheet visible={replyOpen} onClose={() => setReplyOpen(false)} title="Send a reply">
        <Field label="Channel">
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {Object.keys(CHANNEL).map((c) => (
              <Chip key={c} label={c.toUpperCase()} icon={CHANNEL[c].icon} active={channel === c} onPress={() => setChannel(c)} testID={`channel-${c}`} />
            ))}
          </View>
        </Field>
        <Field label="Message">
          <Input value={text} onChangeText={setText} placeholder="Type your reply…" multiline style={{ minHeight: 90, textAlignVertical: "top" }} testID="reply-text" />
        </Field>
        <Button title="Send" icon="send" loading={busy} onPress={sendReply} testID="send-reply" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  msgName: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, flex: 1 },
  msgTime: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  msgContent: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  calIntro: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brandDark, flex: 1 },
  evtTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, marginBottom: 4 },
  evtMeta: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  evtDesc: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: spacing.sm, lineHeight: 17 },
});
