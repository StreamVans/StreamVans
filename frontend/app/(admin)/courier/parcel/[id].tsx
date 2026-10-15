import React, { useCallback, useState } from "react";
import { Image, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { usePolling } from "@/src/hooks/use-polling";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, ChipRow, Field, Input, Loader } from "@/src/components/ui";
import { Sheet } from "@/src/components/Sheet";
import { PhotoAttach } from "@/src/components/PhotoAttach";
import { useToast } from "@/src/components/Toast";
import { useAuth } from "@/src/context/AuthContext";
import { ParcelStatusBadge } from "@/src/components/courier/ParcelBits";
import { SignatureView } from "@/src/components/courier/SignaturePad";
import { courierParcel, courierParcelStatus, courierPatchParcel, courierReattempt, courierRecordIncident, courierTrackingLink } from "@/src/api/courier";
import { fileUrl } from "@/src/api/client";
import { fmtDate, fmtDateTime, statusMeta } from "@/src/utils/courier";
import { confirmAction } from "@/src/utils/confirm";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/** Admin → parcel detail: full history, POD, edit details, incidents, re-attempt/return, share tracking link. */
export default function AdminParcel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { session } = useAuth();
  const [p, setP] = useState<any | null>(null);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState<any>({});
  const [incident, setIncident] = useState(false);
  const [incType, setIncType] = useState("damaged");
  const [incNote, setIncNote] = useState("");
  const [incPhotos, setIncPhotos] = useState<string[]>([]);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => { if (id) courierParcel(id).then(setP).catch(() => toast.show("Could not load parcel", "error")); }, [id, toast]);
  usePolling(load, 20000);

  if (!p) return <View style={{ flex: 1, backgroundColor: colors.bg }}><ScreenHeader title="Parcel" back onBack={() => router.back()} /><Loader /></View>;
  const token = session?.token || "";

  const run = async (key: string, fn: () => Promise<any>, ok: string) => {
    setBusy(key);
    try { await fn(); toast.show(ok, "success"); load(); } catch (e: any) { toast.show(e.message || "Failed", "error"); } finally { setBusy(""); }
  };
  const share = async () => {
    try {
      const l = await courierTrackingLink(p.id);
      if (Platform.OS === "web") { Linking.openURL(l.url); return; }
      await Share.share({ message: `Track your StreamVans parcel ${p.barcode}: ${l.url}` });
    } catch (e: any) { toast.show(e.message || "Could not share", "error"); }
  };
  const confirmStatus = (status: string, label: string) => {
    confirmAction(label, `Mark ${p.barcode} as ${label.toLowerCase()}?`, () => run(status, () => courierParcelStatus(p.id, status, "set by staff"), `Marked ${label.toLowerCase()}`), "Confirm", false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={p.barcode} subtitle={`${p.batch?.partnerName || ""} · ${p.batch?.reference || ""}`} back onBack={() => router.back()} right={<Pressable onPress={share} hitSlop={8} testID="parcel-share"><Ionicons name="share-social" size={22} color="#FFFFFF" /></Pressable>} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Card style={{ marginBottom: spacing.md }} testID="parcel-summary">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
            <ParcelStatusBadge status={p.status} />
            {p.unexpected ? <Badge label="Not on manifest" color={colors.accent} bg={colors.accentTint} /> : null}
            {p.attempts > 1 ? <Badge label={`${p.attempts} attempts`} color={colors.textSecondary} bg={colors.surfaceSubtle} /> : null}
            <Text style={styles.sub}>{p.statusAt ? fmtDateTime(p.statusAt) : ""}</Text>
          </View>
          <Text style={styles.recipient}>{p.recipient || "No recipient"}</Text>
          <Text style={styles.address}>{p.address || "No address"} · <Text style={{ fontFamily: fonts.heading, color: colors.brandDark }}>{p.postcode}</Text> <Text style={styles.sub}>({p.areaCode})</Text></Text>
          {p.phone ? <Pressable onPress={() => Linking.openURL(`tel:${p.phone}`)}><Text style={styles.link}>{p.phone}</Text></Pressable> : null}
          {p.email ? <Text style={styles.sub}>{p.email}</Text> : null}
          {p.notes ? <Text style={styles.note}>📝 {p.notes}</Text> : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.md }}>
            <View style={{ flex: 1 }}><Button small title="Edit details" icon="create" variant="outline" onPress={() => { setForm({ recipient: p.recipient, address: p.address, postcode: p.postcode, phone: p.phone, email: p.email || "", notes: p.notes }); setEdit(true); }} testID="parcel-edit" /></View>
            <View style={{ flex: 1 }}><Button small title="Tracking link" icon="link" variant="outline" onPress={share} testID="parcel-track-link" /></View>
          </View>
        </Card>

        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.cardTitle}>Where it is</Text>
          <Text style={styles.sub}>Batch {p.batch?.reference} · {fmtDate(p.batch?.deliveryDate)} · {p.batch?.depotName || "depot"}</Text>
          {p.round ? (
            <Pressable onPress={() => router.push(`/(admin)/courier/round/${p.roundId}` as any)} style={styles.routeRow} testID="parcel-open-round">
              <Ionicons name="map" size={16} color={colors.brand} />
              <Text style={styles.routeText}>Route {p.round.partnerRouteId} · {p.round.areaCode} · {p.round.driverName || "no driver"}</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ) : <Text style={styles.sub}>Not on a route yet.</Text>}
          {p.loadedAt ? <Text style={styles.sub}>Scanned onto van {fmtDateTime(p.loadedAt)}</Text> : null}
        </Card>

        {p.pod ? (
          <Card style={{ marginBottom: spacing.md }} testID="parcel-pod">
            <Text style={styles.cardTitle}>Proof of delivery</Text>
            <Text style={styles.sub}>{p.pod.podLabel}{p.pod.signedBy ? ` · ${p.pod.signedBy}` : ""} · {fmtDateTime(p.pod.at)} · {p.pod.driverName}{p.pod.barcodeVerified ? " · label verified" : ""}</Text>
            {p.pod.note ? <Text style={styles.note}>“{p.pod.note}”</Text> : null}
            {p.pod.lat ? <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps?q=${p.pod.lat},${p.pod.lng}`)}><Text style={styles.link}>GPS {Number(p.pod.lat).toFixed(5)}, {Number(p.pod.lng).toFixed(5)}</Text></Pressable> : null}
            {p.pod.signaturePaths?.length ? <View style={{ marginTop: spacing.sm }}><SignatureView paths={p.pod.signaturePaths} /></View> : null}
            {p.pod.photos?.length ? (
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm, flexWrap: "wrap" }}>
                {p.pod.photos.map((fid: string) => <Image key={fid} source={{ uri: fileUrl(fid, token) }} style={styles.photo} />)}
              </View>
            ) : null}
          </Card>
        ) : null}

        {p.lastAttempt ? (
          <Card style={{ marginBottom: spacing.md }} testID="parcel-attempt">
            <Text style={styles.cardTitle}>Last attempt</Text>
            <Text style={styles.sub}>{p.lastAttempt.reasonLabel} · {fmtDateTime(p.lastAttempt.at)} · {p.lastAttempt.driverName}</Text>
            {p.lastAttempt.note ? <Text style={styles.note}>“{p.lastAttempt.note}”</Text> : null}
            {p.lastAttempt.photo ? <Image source={{ uri: fileUrl(p.lastAttempt.photo, token) }} style={[styles.photo, { marginTop: spacing.sm }]} /> : null}
          </Card>
        ) : null}

        <Card style={{ marginBottom: spacing.md }}>
          <Text style={styles.cardTitle}>Actions</Text>
          <View style={{ gap: spacing.sm }}>
            {["failed", "returned_to_depot", "damaged"].includes(p.status) ? <Button small title="Schedule re-attempt (back to sorted)" icon="refresh" onPress={() => run("re", () => courierReattempt(p.id), "Parcel back in the routing pool")} loading={busy === "re"} testID="parcel-reattempt" /> : null}
            {["failed", "damaged", "missing", "out_for_delivery", "allocated"].includes(p.status) ? <Button small title="Scanned back at depot" icon="return-down-back" variant="outline" onPress={() => confirmStatus("returned_to_depot", "Back at depot")} loading={busy === "returned_to_depot"} testID="parcel-returned" /> : null}
            {["returned_to_depot", "damaged", "missing", "failed"].includes(p.status) ? <Button small title="Returned to partner" icon="arrow-undo" variant="outline" onPress={() => confirmStatus("returned_to_partner", "Returned to partner")} loading={busy === "returned_to_partner"} testID="parcel-return-partner" /> : null}
            {!["delivered", "returned_to_partner"].includes(p.status) ? <Button small title="Report damaged / missing" icon="warning" variant="danger" onPress={() => { setIncType("damaged"); setIncNote(""); setIncPhotos([]); setIncident(true); }} testID="parcel-incident" /> : null}
          </View>
        </Card>

        {p.incidents?.length ? (
          <Card style={{ marginBottom: spacing.md }}>
            <Text style={styles.cardTitle}>Incidents</Text>
            {p.incidents.map((inc: any) => (
              <View key={inc.id} style={styles.event}>
                <Ionicons name="warning" size={14} color={inc.status === "resolved" ? colors.textMuted : colors.error} style={{ marginTop: 3 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.eventText}>{inc.type} · {inc.status}{inc.note ? ` — ${inc.note}` : ""}</Text>
                  <Text style={styles.eventMeta}>{fmtDateTime(inc.at)} · {inc.by}{inc.resolution ? ` · ${inc.resolution}` : ""}</Text>
                  {inc.photo ? <Image source={{ uri: fileUrl(inc.photo, token) }} style={[styles.photo, { marginTop: spacing.xs }]} testID={`incident-photo-${inc.id}`} /> : null}
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        <Card>
          <Text style={styles.cardTitle}>Status history</Text>
          {(p.statusHistory || []).slice().reverse().map((h: any, i: number) => (
            <View key={`${h.at}-${i}`} style={styles.event}>
              <View style={[styles.dot, { backgroundColor: statusMeta(h.status).color }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.eventText}>{h.label}{h.note ? ` — ${h.note}` : ""}</Text>
                <Text style={styles.eventMeta}>{fmtDateTime(h.at)} · {h.by}</Text>
              </View>
            </View>
          ))}
          {(p.events || []).filter((e: any) => e.kind !== "status").length ? (
            <>
              <Text style={[styles.cardTitle, { marginTop: spacing.md }]}>Other events</Text>
              {(p.events || []).filter((e: any) => e.kind !== "status").map((e: any) => (
                <View key={e.id} style={styles.event}>
                  <Ionicons name="ellipse" size={8} color={colors.brand} style={{ marginTop: 6 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.eventText}>{e.text}</Text>
                    <Text style={styles.eventMeta}>{fmtDateTime(e.at)} · {e.by}</Text>
                  </View>
                </View>
              ))}
            </>
          ) : null}
        </Card>
      </ScrollView>

      <Sheet visible={edit} onClose={() => setEdit(false)} title="Edit parcel details" testID="parcel-edit-sheet">
        {[["recipient", "Recipient"], ["address", "Address"], ["postcode", "Postcode"], ["phone", "Phone"], ["email", "Email (for delivery updates)"], ["notes", "Delivery notes"]].map(([k, l]) => (
          <Field key={k} label={l}><Input value={form[k] || ""} onChangeText={(v) => setForm({ ...form, [k]: v })} autoCapitalize={k === "postcode" ? "characters" : k === "email" ? "none" : "sentences"} keyboardType={k === "email" ? "email-address" : k === "phone" ? "phone-pad" : "default"} testID={`edit-${k}`} /></Field>
        ))}
        <Button title="Save" icon="checkmark" onPress={() => run("edit", async () => { await courierPatchParcel(p.id, form); setEdit(false); }, "Parcel updated")} loading={busy === "edit"} testID="edit-save" />
      </Sheet>

      <Sheet visible={incident} onClose={() => setIncident(false)} title="Record an incident" testID="incident-sheet">
        <Field label="Type">
          <ChipRow>
            {[["damaged", "Damaged"], ["missing", "Missing"], ["other", "Other"]].map(([k, l]) => <Chip key={k} label={l} active={incType === k} onPress={() => setIncType(k)} testID={`inc-${k}`} />)}
          </ChipRow>
        </Field>
        <Field label="What happened?"><Input value={incNote} onChangeText={setIncNote} placeholder="e.g. Box crushed on arrival at depot" testID="inc-note" /></Field>
        <Field label="Photo (optional)" hint="Evidence for the partner claim — camera or your photo library">
          <PhotoAttach photos={incPhotos} onChange={setIncPhotos} max={1} testID="inc" />
        </Field>
        <Text style={styles.sub}>Damaged / missing also updates the parcel status; the original tracking history is kept and the incident is logged for the partner.</Text>
        <Button title="Record incident" icon="warning" variant="danger" onPress={() => run("inc", async () => { await courierRecordIncident(p.id, { type: incType, note: incNote, photo: incPhotos[0] || null }); setIncident(false); }, "Incident recorded")} loading={busy === "inc"} style={{ marginTop: spacing.md }} testID="inc-submit" />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  recipient: { fontFamily: fonts.heading, fontSize: 17, color: colors.text, marginTop: spacing.sm },
  address: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  link: { fontFamily: fonts.semibold, fontSize: 13, color: colors.brand, marginTop: 4 },
  note: { fontFamily: fonts.regular, fontSize: 13, color: colors.text, marginTop: spacing.xs, fontStyle: "italic" },
  cardTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginBottom: 4 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm, backgroundColor: colors.bg, borderRadius: radius.md, padding: spacing.sm, minHeight: 44 },
  routeText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, flex: 1 },
  photo: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.surfaceSubtle },
  event: { flexDirection: "row", gap: spacing.sm, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.divider },
  eventText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text },
  eventMeta: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted, marginTop: 1 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
});
