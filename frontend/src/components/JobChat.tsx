import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Loader } from "@/src/components/ui";
import { getJobChat, sendJobChat } from "@/src/api/client";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Shared in-app chat for a booked job. Customer authenticates with the job
 *  token; the assigned driver with their bearer token. Polls every 4s. */
export function JobChat({ jobId, token, accent = colors.brand }: { jobId: string; token?: string; accent?: string }) {
  const [data, setData] = useState<any>(null);
  const [err, setErr] = useState("");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const load = useCallback(() => {
    getJobChat(jobId, token).then((d) => { setData(d); setErr(""); }).catch((e) => setErr(e.message || "Could not load chat"));
  }, [jobId, token]);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const t = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    return () => clearTimeout(t);
  }, [data?.messages?.length]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || sending) return;
    setSending(true);
    setText("");
    try {
      await sendJobChat(jobId, msg, token);
      load();
    } catch (e: any) {
      setErr(e.message || "Could not send");
      setText(msg);
    } finally {
      setSending(false);
    }
  };

  if (err && !data) {
    return (
      <View style={styles.center}>
        <Ionicons name="chatbubbles-outline" size={40} color={colors.textMuted} />
        <Text style={styles.errText}>{err}</Text>
      </View>
    );
  }
  if (!data) return <Loader />;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, flexGrow: 1 }} testID="chat-messages">
        {(data.messages || []).length === 0 && (
          <Text style={styles.empty}>Say hello 👋 — messages about &ldquo;{data.jobType}&rdquo; with {data.partnerName} appear here.</Text>
        )}
        {(data.messages || []).map((m: any) => {
          const mine = m.sender === data.viewer;
          return (
            <View
              key={m.id}
              style={[styles.bubble, mine
                ? { alignSelf: "flex-end", backgroundColor: accent, borderBottomRightRadius: 4 }
                : { alignSelf: "flex-start", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 }]}
            >
              <Text style={[styles.msg, { color: mine ? "#fff" : colors.text }]}>{m.text}</Text>
              <Text style={[styles.time, { color: mine ? "rgba(255,255,255,0.75)" : colors.textMuted }]}>
                {(m.createdAt || "").slice(11, 16)}
              </Text>
            </View>
          );
        })}
      </ScrollView>
      {err && data ? <Text style={styles.inlineErr}>{err}</Text> : null}
      <View style={styles.inputRow}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Type a message…"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          multiline
          testID="chat-input"
        />
        <Pressable onPress={send} disabled={!text.trim() || sending} style={[styles.sendBtn, { backgroundColor: accent, opacity: text.trim() && !sending ? 1 : 0.5 }]} testID="chat-send">
          <Ionicons name="send" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md, padding: spacing.xl },
  errText: { fontFamily: fonts.medium, fontSize: 14, color: colors.textSecondary, textAlign: "center" },
  inlineErr: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, textAlign: "center", paddingBottom: 4 },
  empty: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: spacing.xl, lineHeight: 19 },
  bubble: { maxWidth: "80%", borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  msg: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  time: { fontFamily: fonts.regular, fontSize: 10, marginTop: 2, alignSelf: "flex-end" },
  inputRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.text, backgroundColor: colors.bg, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 10, maxHeight: 110 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
});
