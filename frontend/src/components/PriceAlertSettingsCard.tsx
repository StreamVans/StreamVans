import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import {
  Badge,
  Button,
  Card,
  Field,
  Input,
  Loader,
  Segmented,
} from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import {
  adminAlertSettings,
  adminAlertSettingsSave,
  adminAlertSettingsTest,
} from "@/src/api/client";
import { colors, fonts, spacing } from "@/src/theme/theme";

type Channel = "auto" | "sms" | "whatsapp";

/** Admin → Alerts: where price/time-slot change alerts are delivered (push to staff devices + SMS/WhatsApp to the admin phone). */
export function PriceAlertSettingsCard() {
  const toast = useToast();
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<Channel>("auto");
  const [smsEnabled, setSmsEnabled] = useState(true);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [twilio, setTwilio] = useState<boolean | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  const apply = useCallback((s: any) => {
    setPhone(s.phone || "");
    setChannel((s.channel as Channel) || "auto");
    setSmsEnabled(s.smsEnabled !== false);
    setPushEnabled(s.pushEnabled !== false);
    setTwilio(!!s.twilioConfigured);
    setDirty(false);
  }, []);

  useEffect(() => {
    adminAlertSettings()
      .then(apply)
      .catch(() => setTwilio(false))
      .finally(() => setLoaded(true));
  }, [apply]);

  const save = async () => {
    setSaving(true);
    try {
      apply(
        await adminAlertSettingsSave({
          phone,
          channel,
          smsEnabled,
          pushEnabled,
        }),
      );
      toast.show("Alert delivery saved", "success");
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    try {
      const r = await adminAlertSettingsTest();
      const parts = [
        r.pushError
          ? `push unavailable until deployed`
          : `push → ${r.push} staff account${r.push === 1 ? "" : "s"}`,
      ];
      if (r.message)
        parts.push(
          `${r.message.channel === "whatsapp" ? "WhatsApp" : "SMS"} ${r.message.status} → ${r.message.to}`,
        );
      toast.show(`Test alert sent (${parts.join(", ")})`, "success");
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card testID="price-alert-settings">
      <View style={styles.head}>
        <Text style={styles.title}>Price change alerts</Text>
        <Badge
          label={twilio === null ? "…" : twilio ? "Twilio ready" : "Twilio off"}
          color={twilio ? colors.success : colors.warning}
          bg={twilio ? colors.successTint : colors.warningTint}
          icon="chatbubble-ellipses"
        />
      </View>
      <Text style={styles.sub}>
        The moment the website changes a price or time slot, staff are told
        here, by push notification and by text.
      </Text>

      {!loaded ? (
        <Loader />
      ) : (
        <>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>Push to staff devices</Text>
            <Switch
              value={pushEnabled}
              onValueChange={(v) => {
                setPushEnabled(v);
                setDirty(true);
              }}
              trackColor={{ true: colors.brand }}
              testID="alert-push-toggle"
            />
          </View>
          <View style={styles.toggleRow}>
            <Text style={styles.toggleLabel}>
              SMS / WhatsApp to admin phone
            </Text>
            <Switch
              value={smsEnabled}
              onValueChange={(v) => {
                setSmsEnabled(v);
                setDirty(true);
              }}
              trackColor={{ true: colors.brand }}
              testID="alert-sms-toggle"
            />
          </View>

          {smsEnabled ? (
            <>
              <Field
                label="Admin mobile number"
                hint="UK or international, e.g. 07555 707685"
              >
                <Input
                  value={phone}
                  onChangeText={(t) => {
                    setPhone(t);
                    setDirty(true);
                  }}
                  placeholder="07555 707685"
                  keyboardType="phone-pad"
                  autoComplete="tel"
                  leftIcon="call"
                  testID="alert-phone-input"
                />
              </Field>
              <Field label="Channel">
                <Segmented<Channel>
                  options={[
                    { key: "auto", label: "WhatsApp → SMS" },
                    { key: "whatsapp", label: "WhatsApp" },
                    { key: "sms", label: "SMS" },
                  ]}
                  value={channel}
                  onChange={(k) => {
                    setChannel(k);
                    setDirty(true);
                  }}
                  testID="alert-channel"
                />
              </Field>
            </>
          ) : null}

          <View style={styles.actions}>
            <Button
              title="Save"
              icon="save"
              small
              full={false}
              onPress={save}
              loading={saving}
              disabled={!dirty}
              testID="alert-settings-save"
            />
            <Button
              title="Send test alert"
              icon="paper-plane"
              small
              full={false}
              variant="outline"
              onPress={test}
              loading={testing}
              disabled={dirty}
              testID="alert-settings-test"
            />
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  title: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
    marginBottom: spacing.md,
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.sm,
    minHeight: 44,
  },
  toggleLabel: { fontFamily: fonts.medium, fontSize: 14, color: colors.text },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
    marginTop: spacing.sm,
    flexWrap: "wrap",
  },
});
