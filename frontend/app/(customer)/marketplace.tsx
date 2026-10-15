import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, EmptyState, Field, Input, SectionTitle } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { AddressPicker } from "@/src/components/SavedAddresses";
import { useAuth } from "@/src/context/AuthContext";
import { myOrders, postJob, uploadJobPhotoBase64 } from "@/src/api/client";
import { pickImage } from "@/src/utils/pickImage";
import { jobStatusMeta, nextDays } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

const DAYS = nextDays(14);
const TIMES = ["Morning", "Afternoon", "Evening", "Flexible"];
const EMPTY = { jobType: "", pickupFull: "", deliveryFull: "", itemDescription: "", accessNotes: "", budget: "" };

export default function Marketplace() {
  const toast = useToast();
  const { profile } = useAuth();
  const [f, setF] = useState({ ...EMPTY });
  const [date, setDate] = useState(DAYS[2].iso);
  const [time, setTime] = useState("Morning");
  const [photoIds, setPhotoIds] = useState<string[]>([]);
  const [posting, setPosting] = useState(false);
  const [jobs, setJobs] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const load = useCallback(() => {
    myOrders().then((d) => setJobs(d.jobs || [])).catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const addPhoto = async () => {
    const img = await pickImage();
    if (!img) return;
    try {
      const { fileId } = await uploadJobPhotoBase64(img);
      setPhotoIds((p) => [...p, fileId]);
      toast.show("Photo added", "success");
    } catch (e: any) {
      toast.show(e.message || "Upload failed", "error");
    }
  };

  const submit = async () => {
    if (!f.jobType.trim()) return toast.show("What do you need moving?", "error");
    if (!profile?.phone) return toast.show("Add a phone number in your account first", "error");
    setPosting(true);
    try {
      await postJob({
        jobType: f.jobType, pickupFull: f.pickupFull, deliveryFull: f.deliveryFull,
        date, timePreference: time, itemDescription: f.itemDescription,
        accessNotes: f.accessNotes, budget: f.budget, photoFileIds: photoIds,
        customerName: profile.name, customerEmail: profile.email, customerPhone: profile.phone,
      });
      toast.show("Job posted — drivers can now bid", "success");
      setF({ ...EMPTY }); setPhotoIds([]);
      load();
    } catch (e: any) {
      toast.show(e.message || "Could not post job", "error");
    } finally {
      setPosting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Compare driver quotes" subtitle="Post your job · verified drivers send offers · you choose" back />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); setTimeout(() => setRefreshing(false), 600); }} />}
      >
        <SectionTitle title="Post a new job" />
        <Card>
          <Field label="What do you need moving?"><Input value={f.jobType} onChangeText={set("jobType")} placeholder="e.g. House removal, sofa delivery" leftIcon="cube" testID="job-type" /></Field>
          <Field label="Pickup address">
            <Input value={f.pickupFull} onChangeText={set("pickupFull")} placeholder="12 Oak Lane, Dundee DD1 2AB" leftIcon="location" />
          </Field>
          <AddressPicker onPick={(a) => setF((prev: any) => ({ ...prev, pickupFull: a }))} testID="pick-pickup" />
          <Field label="Drop-off address">
            <Input value={f.deliveryFull} onChangeText={set("deliveryFull")} placeholder="48 Elm Road, Edinburgh EH1 4DY" leftIcon="flag" />
          </Field>
          <AddressPicker onPick={(a) => setF((prev: any) => ({ ...prev, deliveryFull: a }))} testID="pick-dropoff" />
          <Field label="Preferred date">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
              {DAYS.map((d) => <Chip key={d.iso} label={`${d.weekday} ${d.day}`} active={date === d.iso} onPress={() => setDate(d.iso)} />)}
            </ScrollView>
          </Field>
          <Field label="Time preference">
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {TIMES.map((t) => <Chip key={t} label={t} active={time === t} onPress={() => setTime(t)} />)}
            </View>
          </Field>
          <Field label="Item description"><Input value={f.itemDescription} onChangeText={set("itemDescription")} placeholder="What's being moved, sizes, quantity…" multiline style={{ height: 70, textAlignVertical: "top" }} /></Field>
          <Field label="Access notes (optional)"><Input value={f.accessNotes} onChangeText={set("accessNotes")} placeholder="Stairs, parking, lift…" /></Field>
          <Field label="Budget (optional)"><Input value={f.budget} onChangeText={set("budget")} placeholder="£250" leftIcon="cash" /></Field>
          <Pressable onPress={addPhoto} style={styles.photoBtn} testID="add-photo">
            <Ionicons name="camera" size={18} color={colors.brand} />
            <Text style={styles.photoText}>{photoIds.length ? `${photoIds.length} photo(s) added` : "Add photos (optional)"}</Text>
          </Pressable>
          <Button title="Post job" icon="megaphone" onPress={submit} loading={posting} testID="post-job" />
        </Card>

        <View style={{ height: spacing.xl }} />
        <SectionTitle title="My posted jobs" />
        {jobs.length === 0 ? (
          <EmptyState icon="megaphone-outline" title="No jobs yet" subtitle="Post a job above and drivers will start bidding." />
        ) : (
          jobs.map((j) => {
            const sm = jobStatusMeta(j.status);
            return (
              <Card key={j.id} flat style={{ marginBottom: spacing.sm }} onPress={() => router.push(`/(customer)/job/${j.id}?token=${j.token}`)} testID={`myjob-${j.id}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.jobTitle}>{j.jobType}</Text>
                    <Text style={styles.jobMeta}>{j.pickupArea} → {j.deliveryArea} · {j.date || "flexible"}</Text>
                  </View>
                  <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
                </View>
                <View style={styles.jobFooter}>
                  <Text style={styles.bids}><Ionicons name="pricetags" size={12} color={colors.accent} /> {j.bidCount || 0} bid(s)</Text>
                  <Text style={styles.budget}>{j.acceptedAmount ? `£${j.acceptedAmount}` : j.budget || ""}</Text>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  photoBtn: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md, marginBottom: spacing.sm },
  photoText: { fontFamily: fonts.medium, fontSize: 13, color: colors.brand },
  jobTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text },
  jobMeta: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  jobFooter: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.divider },
  bids: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary },
  budget: { fontFamily: fonts.display, fontSize: 15, color: colors.text },
});
