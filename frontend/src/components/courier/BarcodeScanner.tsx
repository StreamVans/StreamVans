import React, { useEffect, useRef, useState } from "react";
import { Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import Ionicons from "@react-native-vector-icons/ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Input } from "@/src/components/ui";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

export type ScanStatus = { code: string; tone: "ok" | "warn" | "error" | "info"; text: string } | null;

const BARCODE_TYPES: any[] = ["qr", "code128", "code39", "code93", "ean13", "ean8", "upc_a", "upc_e", "itf14", "codabar", "datamatrix", "pdf417", "aztec"];
const TONE: Record<string, string> = { ok: colors.success, warn: colors.warning, error: colors.error, info: colors.brand };

/**
 * Full-screen barcode scanner (camera on device, with a type-it-in fallback).
 * Follows the permissions contract: explain → ask once → if blocked, Open Settings; never dead-ends.
 */
export function BarcodeScanner({
  visible,
  title = "Scan parcel label",
  hint = "Point the camera at the barcode",
  status,
  continuous = true,
  onDetected,
  onClose,
}: {
  visible: boolean;
  title?: string;
  hint?: string;
  status?: ScanStatus;
  continuous?: boolean;
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [perm, requestPerm] = useCameraPermissions();
  const [manual, setManual] = useState("");
  const [typing, setTyping] = useState(Platform.OS === "web");
  const [asked, setAsked] = useState(false);
  const lastRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  useEffect(() => {
    if (visible) {
      setManual("");
      lastRef.current = { code: "", at: 0 };
    }
  }, [visible]);

  const granted = !!perm?.granted;
  const blocked = !!perm && !perm.granted && !perm.canAskAgain;

  const handleScanned = ({ data }: { data: string }) => {
    const code = (data || "").trim();
    if (!code) return;
    const now = Date.now();
    // Debounce the same label for 2.5s so a steady hand doesn't double-fire.
    if (lastRef.current.code === code && now - lastRef.current.at < 2500) return;
    lastRef.current = { code, at: now };
    onDetected(code);
    if (!continuous) onClose();
  };

  const submitManual = () => {
    const code = manual.trim();
    if (!code) return;
    onDetected(code);
    setManual("");
    if (!continuous) onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.hint}>{hint}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={12} style={styles.close} testID="scanner-close">
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.viewport}>
          {!typing && granted && visible ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
              onBarcodeScanned={handleScanned}
            />
          ) : null}
          {!typing && !granted ? (
            <View style={styles.permBox}>
              <Ionicons name="camera" size={40} color="#FFFFFF" />
              <Text style={styles.permTitle}>Camera access needed</Text>
              <Text style={styles.permText}>
                We use the camera only to read parcel barcodes so you can receive, sort and deliver faster. Nothing is recorded.
              </Text>
              {blocked ? (
                <Button title="Open Settings" icon="settings" variant="outline" onPress={() => Linking.openSettings()} style={{ marginTop: spacing.md }} testID="scanner-open-settings" />
              ) : (
                <Button
                  title={asked ? "Allow camera" : "Enable camera"}
                  icon="camera"
                  onPress={async () => {
                    setAsked(true);
                    await requestPerm();
                  }}
                  style={{ marginTop: spacing.md }}
                  testID="scanner-enable-camera"
                />
              )}
            </View>
          ) : null}
          {!typing && granted ? <View pointerEvents="none" style={styles.frame} /> : null}
          {typing ? (
            <View style={styles.permBox}>
              <Ionicons name="keypad" size={36} color="#FFFFFF" />
              <Text style={styles.permTitle}>Type the barcode</Text>
              <Text style={styles.permText}>Enter the code printed under the barcode on the label.</Text>
            </View>
          ) : null}
        </View>

        {status ? (
          <View style={[styles.status, { backgroundColor: TONE[status.tone] || colors.brand }]} testID="scanner-status">
            <Text style={styles.statusCode}>{status.code}</Text>
            <Text style={styles.statusText}>{status.text}</Text>
          </View>
        ) : null}

        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Input
                value={manual}
                onChangeText={setManual}
                placeholder="Barcode, e.g. NLP100001"
                autoCapitalize="characters"
                autoCorrect={false}
                onSubmitEditing={submitManual}
                returnKeyType="done"
                leftIcon="barcode"
                testID="scanner-manual-input"
              />
            </View>
            <Button small full={false} title="Enter" onPress={submitManual} testID="scanner-manual-submit" />
          </View>
          {Platform.OS !== "web" ? (
            <Pressable onPress={() => setTyping((t) => !t)} style={styles.toggle} testID="scanner-toggle-mode">
              <Ionicons name={typing ? "camera" : "keypad"} size={16} color={colors.brandBright} />
              <Text style={styles.toggleText}>{typing ? "Use camera instead" : "Type it in instead"}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.brandDark },
  header: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
  title: { fontFamily: fonts.heading, fontSize: 18, color: "#FFFFFF" },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: "rgba(255,255,255,0.7)", marginTop: 2 },
  close: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center" },
  viewport: { flex: 1, margin: spacing.lg, borderRadius: radius.xl, overflow: "hidden", backgroundColor: "#000000", alignItems: "center", justifyContent: "center" },
  frame: { position: "absolute", width: "72%", height: 160, borderWidth: 3, borderColor: "rgba(255,255,255,0.85)", borderRadius: radius.lg },
  permBox: { padding: spacing.xl, alignItems: "center" },
  permTitle: { fontFamily: fonts.heading, fontSize: 17, color: "#FFFFFF", marginTop: spacing.md },
  permText: { fontFamily: fonts.regular, fontSize: 13, color: "rgba(255,255,255,0.75)", textAlign: "center", marginTop: spacing.xs, lineHeight: 19 },
  status: { marginHorizontal: spacing.lg, borderRadius: radius.md, padding: spacing.md, flexDirection: "row", alignItems: "center", gap: spacing.md },
  statusCode: { fontFamily: fonts.heading, fontSize: 14, color: "#FFFFFF" },
  statusText: { fontFamily: fonts.medium, fontSize: 13, color: "#FFFFFF", flex: 1 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: colors.brandDark },
  toggle: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: spacing.md },
  toggleText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brandBright },
});
