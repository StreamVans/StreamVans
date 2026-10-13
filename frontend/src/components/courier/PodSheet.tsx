import React, { useEffect, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import * as Location from "expo-location";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Badge, Button, Chip, ChipRow, Field, Input } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { useToast } from "@/src/components/Toast";
import { pickImage, takePhoto } from "@/src/utils/pickImage";
import { driverDeliver, driverFail } from "@/src/api/courier";
import { SignaturePad } from "@/src/components/courier/SignaturePad";
import { BarcodeScanner, ScanStatus } from "@/src/components/courier/BarcodeScanner";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

type Props = {
  visible: boolean;
  parcel: any | null;
  mode: "deliver" | "fail";
  verified?: boolean;
  podTypes: Record<string, string>;
  failReasons: Record<string, string>;
  onClose: () => void;
  onDone: (parcel: any) => void;
};

/** Proof-of-delivery / failed-attempt sheet — mirrors the website's driver flow. */
export function PodSheet({ visible, parcel, mode, verified = false, podTypes, failReasons, onClose, onDone }: Props) {
  const toast = useToast();
  const isDeliver = mode === "deliver";
  const [podType, setPodType] = useState("photo");
  const [signedBy, setSignedBy] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("no_answer");
  const [photos, setPhotos] = useState<string[]>([]);
  const [paths, setPaths] = useState<string[]>([]);
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [isVerified, setIsVerified] = useState(verified);
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStatus, setScanStatus] = useState<ScanStatus>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPodType("photo"); setSignedBy(""); setNote(""); setReason("no_answer"); setPhotos([]); setPaths([]); setIsVerified(verified); setScanStatus(null);
    // GPS is best-effort proof: only if permission was already granted (never prompt from inside the sheet).
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!perm.granted) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      } catch {
        /* no fix available */
      }
    })();
  }, [visible, verified]);

  const addPhoto = async (fromCamera: boolean) => {
    const uri = fromCamera ? await takePhoto() : await pickImage();
    if (uri) setPhotos((p) => [...p, uri].slice(0, 4));
  };

  const submit = async () => {
    if (!parcel) return;
    setBusy(true);
    try {
      let res;
      if (isDeliver) {
        if (podType === "photo" && photos.length === 0) throw new Error("Take a photo of the parcel at the address.");
        if (podType === "signature" && paths.length === 0) throw new Error("Ask the recipient to sign.");
        if ((podType === "safe_place" || podType === "neighbour") && !note.trim() && !signedBy.trim()) {
          throw new Error(podType === "neighbour" ? "Enter the neighbour's name / door number." : "Say where you left it.");
        }
        res = await driverDeliver(parcel.id, { podType, signedBy, note, lat: gps?.lat ?? null, lng: gps?.lng ?? null, photos, signaturePaths: paths, barcodeVerified: isVerified });
        toast.show(`${parcel.barcode} delivered`, "success");
      } else {
        res = await driverFail(parcel.id, { reason, note, lat: gps?.lat ?? null, lng: gps?.lng ?? null, photo: photos[0] || null });
        toast.show(`${parcel.barcode} marked failed — bring it back to the depot`, "info");
      }
      onDone(res);
    } catch (e: any) {
      toast.show(e?.message || "Could not save.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (!parcel) return null;
  return (
    <Sheet visible={visible} onClose={onClose} title={isDeliver ? "Confirm delivery" : "Failed attempt"} testID="pod-sheet">
      <View style={styles.parcelRow}>
        <Ionicons name="cube" size={18} color={colors.brand} />
        <Text style={styles.barcode}>{parcel.barcode}</Text>
        <Text style={styles.recipient} numberOfLines={1}>{parcel.recipient || ""}</Text>
        {isVerified ? <Badge label="Label verified" color={colors.success} bg={colors.successTint} icon="shield-checkmark" /> : null}
      </View>
      {!isVerified ? (
        <Pressable onPress={() => setScanOpen(true)} style={styles.verify} testID="pod-verify-scan">
          <Ionicons name="barcode-outline" size={18} color={colors.brand} />
          <Text style={styles.verifyText}>Scan the label to verify it&apos;s this parcel (recommended)</Text>
        </Pressable>
      ) : null}

      {isDeliver ? (
        <>
          <Field label="Proof of delivery">
            <ChipRow>
              {Object.entries(podTypes).map(([k, v]) => <Chip key={k} label={v} active={podType === k} onPress={() => setPodType(k)} testID={`pod-type-${k}`} />)}
            </ChipRow>
          </Field>
          {podType === "signature" ? <SignaturePad paths={paths} onChange={setPaths} testID="signature-pad" /> : null}
          {["signature", "neighbour", "handed"].includes(podType) ? (
            <Field label={podType === "neighbour" ? "Neighbour name / door number *" : "Recipient name"}>
              <Input value={signedBy} onChangeText={setSignedBy} placeholder={podType === "neighbour" ? "e.g. No. 14 — Mrs Khan" : "Who received it?"} testID="pod-signed-by" />
            </Field>
          ) : null}
          <Field label={podType === "safe_place" ? "Where did you leave it? *" : "Note (optional)"}>
            <Input value={note} onChangeText={setNote} placeholder={podType === "safe_place" ? "e.g. Behind the recycling bin" : "Anything the customer should know"} testID="pod-note" />
          </Field>
        </>
      ) : (
        <>
          <Field label="Reason">
            <ChipRow>
              {Object.entries(failReasons).map(([k, v]) => <Chip key={k} label={v} active={reason === k} onPress={() => setReason(k)} testID={`fail-reason-${k}`} />)}
            </ChipRow>
          </Field>
          <Field label="What happened? (optional)">
            <Input value={note} onChangeText={setNote} placeholder="e.g. Card left, will retry tomorrow" testID="fail-note" />
          </Field>
        </>
      )}

      <Field label={isDeliver ? (podType === "photo" ? "Photo at the address *" : "Add photo (optional)") : "Photo (optional)"}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {photos.map((uri, i) => (
            <View key={i} style={styles.thumbWrap}>
              <Image source={{ uri }} style={styles.thumb} />
              <Pressable onPress={() => setPhotos((p) => p.filter((_, j) => j !== i))} style={styles.thumbX} hitSlop={6}>
                <Ionicons name="close" size={12} color="#FFFFFF" />
              </Pressable>
            </View>
          ))}
          {photos.length < (isDeliver ? 4 : 1) ? (
            <>
              {Platform.OS !== "web" ? (
                <Pressable onPress={() => addPhoto(true)} style={styles.addPhoto} testID="pod-take-photo">
                  <Ionicons name="camera" size={22} color={colors.brand} />
                  <Text style={styles.addPhotoText}>Camera</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => addPhoto(false)} style={styles.addPhoto} testID="pod-pick-photo">
                <Ionicons name="images" size={22} color={colors.brand} />
                <Text style={styles.addPhotoText}>Library</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </Field>

      <View style={styles.gps}>
        <Ionicons name="location" size={14} color={gps ? colors.success : colors.textMuted} />
        <Text style={styles.gpsText}>{gps ? `GPS captured (${gps.lat.toFixed(4)}, ${gps.lng.toFixed(4)})` : "GPS not captured — turn on live location for stronger proof"}</Text>
      </View>

      <Button
        title={isDeliver ? "Confirm delivered" : "Confirm failed attempt"}
        icon={isDeliver ? "checkmark-circle" : "alert-circle"}
        variant={isDeliver ? "success" : "danger"}
        onPress={submit}
        loading={busy}
        style={{ marginTop: spacing.md }}
        testID="pod-submit"
      />

      <BarcodeScanner
        visible={scanOpen}
        title="Verify parcel label"
        hint={`Scan the barcode — expecting ${parcel.barcode}`}
        continuous
        status={scanStatus}
        onDetected={(code) => {
          if (code.trim().toUpperCase() === String(parcel.barcode).trim().toUpperCase()) {
            setIsVerified(true);
            setScanStatus(null);
            setScanOpen(false);
            toast.show("Barcode matches this parcel", "success");
          } else {
            setScanStatus({ code, tone: "error", text: `Wrong parcel — this one is ${parcel.barcode}.` });
          }
        }}
        onClose={() => { setScanOpen(false); setScanStatus(null); }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  parcelRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md, flexWrap: "wrap" },
  barcode: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  recipient: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, flexShrink: 1 },
  verify: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.brandTint, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.md },
  verifyText: { fontFamily: fonts.medium, fontSize: 13, color: colors.brand, flex: 1 },
  thumbWrap: { width: 64, height: 64, borderRadius: radius.md, overflow: "hidden" },
  thumb: { width: 64, height: 64 },
  thumbX: { position: "absolute", top: 3, right: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  addPhoto: { width: 64, height: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brandTintBorder, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center", gap: 2 },
  addPhotoText: { fontFamily: fonts.medium, fontSize: 11, color: colors.brand },
  gps: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.xs },
  gpsText: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, flex: 1 },
});
