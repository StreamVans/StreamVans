import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";

import { ScreenHeader } from "@/src/components/Header";
import { Sheet } from "@/src/components/Sheet";
import { Badge, Button, Card, Chip, Field, Input, Loader } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { api } from "@/src/api/client";
import { pickImage } from "@/src/utils/pickImage";
import { DOC_TYPES, VEHICLES } from "@/src/constants/company";
import { docStatusMeta } from "@/src/utils/format";
import { colors, fonts, fontSize, radius, spacing } from "@/src/theme/theme";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TIMES = ["AM", "PM", "Evening"];

export default function Verification() {
  const toast = useToast();
  const [p, setP] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [docOpen, setDocOpen] = useState<any>(null);
  const [docImage, setDocImage] = useState<string | null>(null);
  const [dvla, setDvla] = useState("");
  const [availOpen, setAvailOpen] = useState(false);
  const [days, setDays] = useState<string[]>([]);
  const [times, setTimes] = useState<string[]>([]);
  const [areas, setAreas] = useState("");
  const [vehicle, setVehicle] = useState("transit");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api("/driver/profile");
      setP(data);
      setDvla(data.dvla_code || "");
      setDays(data.availability?.days || []);
      setTimes(data.availability?.times || []);
      setAreas((data.availability?.areas || []).join(", "));
      setVehicle(data.vehicle_type || "transit");
    } catch (e: any) {
      toast.show(e.message || "Could not load profile", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openDoc = (d: any) => {
    setDocOpen(d);
    setDocImage(p?.documents?.[d.key]?.image || null);
  };

  const uploadDoc = async () => {
    const uri = await pickImage();
    if (!uri) return toast.show("No image selected. Check photo permissions.", "info");
    setDocImage(uri);
  };

  const submitDoc = async () => {
    if (!docImage) return toast.show("Add a photo of the document", "error");
    setBusy(true);
    try {
      await api("/driver/documents", { method: "POST", body: { type: docOpen.key, image: docImage } });
      toast.show(`${docOpen.label} uploaded — pending review`, "success");
      setDocOpen(null);
      setDocImage(null);
      load();
    } catch (e: any) {
      toast.show(e.message || "Upload failed", "error");
    } finally {
      setBusy(false);
    }
  };

  const saveDvla = async () => {
    try {
      await api("/driver/dvla", { method: "PUT", body: { dvla_code: dvla } });
      toast.show("DVLA check code saved", "success");
    } catch (e: any) {
      toast.show(e.message, "error");
    }
  };

  const saveAvailability = async () => {
    setBusy(true);
    try {
      await api("/driver/availability", { method: "PUT", body: { days, times, areas: areas.split(",").map((a) => a.trim()).filter(Boolean), vehicle_type: vehicle } });
      toast.show("Availability updated", "success");
      setAvailOpen(false);
      load();
    } catch (e: any) {
      toast.show(e.message, "error");
    } finally {
      setBusy(false);
    }
  };

  if (loading || !p) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScreenHeader title="Verification" variant="driver" />
        <Loader />
      </View>
    );
  }

  const overall = docStatusMeta(p.status);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Verification" subtitle="Documents & compliance" variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.lg }}>
        <Card style={{ backgroundColor: overall.bg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Ionicons name={overall.icon as any} size={28} color={overall.color} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.statusTitle, { color: overall.color }]}>Status: {overall.label}</Text>
              <Text style={styles.statusSub}>
                {p.status === "approved" ? "You're verified and can bid for jobs." : p.status === "rejected" ? "Some documents were rejected. Please re-upload." : "Upload your documents to get verified by StreamVans."}
              </Text>
            </View>
          </View>
        </Card>

        <Card>
          <Text style={styles.h}>Required documents</Text>
          {DOC_TYPES.map((d) => {
            const doc = p.documents?.[d.key];
            const meta = docStatusMeta(doc?.status);
            return (
              <Pressable key={d.key} style={styles.docRow} onPress={() => openDoc(d)} testID={`doc-${d.key}`}>
                <View style={styles.docIcon}><Ionicons name={d.icon as any} size={18} color={colors.brand} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.docLabel}>{d.label}</Text>
                  <Text style={styles.docHint}>{d.required ? "Required" : "If applicable"}</Text>
                </View>
                <Badge label={meta.label} color={meta.color} bg={meta.bg} icon={meta.icon} />
              </Pressable>
            );
          })}
        </Card>

        <Card>
          <Text style={styles.h}>DVLA licence check code</Text>
          <Text style={styles.muted}>Generate a share code at gov.uk and enter it here so we can confirm your driving entitlement, points and disqualifications.</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flex: 1 }}>
              <Input value={dvla} onChangeText={setDvla} placeholder="e.g. Ab3 9xY zK7" autoCapitalize="characters" testID="dvla-input" />
            </View>
            <Button title="Save" small full={false} onPress={saveDvla} testID="save-dvla" />
          </View>
        </Card>

        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
            <Text style={[styles.h, { marginBottom: 0 }]}>Availability</Text>
            <Button title="Edit" small full={false} variant="ghost" icon="create" onPress={() => setAvailOpen(true)} testID="edit-availability" />
          </View>
          <Text style={styles.muted}>Days: {(p.availability?.days || []).join(", ") || "—"}</Text>
          <Text style={styles.muted}>Times: {(p.availability?.times || []).join(", ") || "—"}</Text>
          <Text style={styles.muted}>Areas: {(p.availability?.areas || []).join(", ") || "—"}</Text>
          <Text style={styles.muted}>Vehicle: {VEHICLES.find((v) => v.key === p.vehicle_type)?.label || "—"}</Text>
        </Card>
      </ScrollView>

      {/* Document upload sheet */}
      <Sheet visible={!!docOpen} onClose={() => { setDocOpen(null); setDocImage(null); }} title={docOpen?.label}>
        {docOpen && (
          <>
            {docImage ? (
              <Image source={{ uri: docImage }} style={styles.preview} contentFit="cover" />
            ) : (
              <Pressable style={styles.uploadBox} onPress={uploadDoc} testID="upload-doc">
                <Ionicons name="cloud-upload" size={34} color={colors.brand} />
                <Text style={styles.uploadText}>Tap to upload a photo</Text>
              </Pressable>
            )}
            {docImage && <Button title="Choose a different photo" variant="ghost" icon="image" onPress={uploadDoc} style={{ marginBottom: spacing.sm }} />}
            <Button title="Submit for review" icon="checkmark" loading={busy} onPress={submitDoc} variant="driver" testID="submit-doc" />
          </>
        )}
      </Sheet>

      {/* Availability sheet */}
      <Sheet visible={availOpen} onClose={() => setAvailOpen(false)} title="Set availability">
        <Field label="Days available">
          <View style={styles.wrap}>
            {DAYS.map((d) => (
              <Chip key={d} label={d} active={days.includes(d)} onPress={() => setDays((x) => (x.includes(d) ? x.filter((i) => i !== d) : [...x, d]))} />
            ))}
          </View>
        </Field>
        <Field label="Times">
          <View style={styles.wrap}>
            {TIMES.map((t) => (
              <Chip key={t} label={t} active={times.includes(t)} onPress={() => setTimes((x) => (x.includes(t) ? x.filter((i) => i !== t) : [...x, t]))} />
            ))}
          </View>
        </Field>
        <Field label="Areas covered" hint="Comma separated, e.g. Dundee, Perth">
          <Input value={areas} onChangeText={setAreas} placeholder="Dundee, Perth, Edinburgh" testID="areas-input" />
        </Field>
        <Field label="Primary vehicle">
          <View style={styles.wrap}>
            {VEHICLES.map((v) => (
              <Chip key={v.key} label={v.label} active={vehicle === v.key} onPress={() => setVehicle(v.key)} />
            ))}
          </View>
        </Field>
        <Button title="Save availability" icon="checkmark" loading={busy} onPress={saveAvailability} variant="driver" testID="save-availability" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  h: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.md },
  muted: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginTop: 2 },
  statusTitle: { fontFamily: fonts.heading, fontSize: 16 },
  statusSub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  docRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  docIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center" },
  docLabel: { fontFamily: fonts.semibold, fontSize: 15, color: colors.text },
  docHint: { fontFamily: fonts.regular, fontSize: 12, color: colors.textMuted, marginTop: 1 },
  uploadBox: { height: 150, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.brandTintBorder, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center", gap: spacing.sm, marginBottom: spacing.md },
  uploadText: { fontFamily: fonts.medium, fontSize: 14, color: colors.brand },
  preview: { width: "100%", height: 180, borderRadius: radius.lg, marginBottom: spacing.md },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
});
