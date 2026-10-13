import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import Ionicons from "@react-native-vector-icons/ionicons";
import { ScreenHeader } from "@/src/components/Header";
import { Badge, Button, Card, Chip, Divider, ListRow, SectionTitle, Stars } from "@/src/components/ui";
import { useToast } from "@/src/components/Toast";
import { DeleteAccountCard } from "@/src/components/DeleteAccountCard";
import { useAuth } from "@/src/context/AuthContext";
import { deleteDriverAccount, uploadDriverDocBase64 } from "@/src/api/client";
import { pickImage, takePhoto } from "@/src/utils/pickImage";
import { LEGAL } from "@/src/constants/legal";
import { driverStatusMeta } from "@/src/utils/format";
import { colors, fonts, spacing } from "@/src/theme/theme";

const DOC_TYPES = ["Driving licence", "ID / Right to work", "Insurance", "Vehicle photo"];

export default function DriverAccount() {
  const toast = useToast();
  const { profile, refreshDriver, signOut } = useAuth();
  const [docType, setDocType] = useState(DOC_TYPES[0]);
  const [uploading, setUploading] = useState(false);

  useFocusEffect(useCallback(() => { refreshDriver(); }, []));

  const upload = async (fromCamera: boolean) => {
    const img = fromCamera ? await takePhoto() : await pickImage();
    if (!img) return;
    setUploading(true);
    try {
      await uploadDriverDocBase64(docType, img);
      toast.show(`${docType} uploaded`, "success");
      refreshDriver();
    } catch (e: any) { toast.show(e.message || "Upload failed", "error"); }
    finally { setUploading(false); }
  };

  const sm = driverStatusMeta(profile?.status);
  const docs = profile?.documents || [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Account" subtitle={profile?.email} variant="driver" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={styles.avatar}><Ionicons name="car" size={24} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{profile?.name}</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 }}>
                <Stars rating={profile?.rating || 0} />
                <Text style={styles.meta}>{profile?.rating || 0} ({profile?.reviewCount || 0}) · {profile?.badge}</Text>
              </View>
            </View>
            <Badge label={sm.label} color={sm.color} bg={sm.bg} icon={sm.icon} />
          </View>
          <Divider style={{ marginVertical: spacing.md }} />
          <Text style={styles.meta}>{profile?.vehicleMakeModel || profile?.vehicleType} · {profile?.vehicleReg}</Text>
          <Text style={styles.meta}>Coverage: {profile?.coverageArea || "—"}</Text>
          {profile?.status === "pending" && <Text style={styles.pending}>⏳ Your account is under review. Upload your documents below to speed up verification.</Text>}
          {profile?.status === "rejected" && <Text style={styles.rejected}>Your application was rejected. {profile?.adminNote || ""}</Text>}
        </Card>

        <Card>
          <SectionTitle title="Verification documents" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>
            {DOC_TYPES.map((t) => <Chip key={t} label={t} active={docType === t} onPress={() => setDocType(t)} />)}
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <Button small title="Choose file" icon="image" variant="driver" onPress={() => upload(false)} loading={uploading} />
            <Button small title="Camera" icon="camera" variant="ghost" onPress={() => upload(true)} loading={uploading} />
          </View>
          {docs.length > 0 && (
            <View style={{ marginTop: spacing.md }}>
              {docs.map((d: any, i: number) => (
                <View key={i} style={styles.docRow}>
                  <Ionicons name="document-attach" size={16} color={colors.success} />
                  <Text style={styles.docText}>{d.type}</Text>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                </View>
              ))}
            </View>
          )}
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Support</Text>
          <ListRow icon="help-circle" title="Help & Support" onPress={() => router.push("/(driver)/support")} />
          <Divider />
          <ListRow icon="notifications" title="Notifications" onPress={() => router.push("/(driver)/notifications")} />
        </Card>

        <Card>
          <Text style={styles.sectionTitle}>Legal</Text>
          {LEGAL.map((l, i) => (
            <View key={l.slug}>
              <ListRow icon="document-text" title={l.title} onPress={() => router.push(`/legal/${l.slug}`)} />
              {i < LEGAL.length - 1 && <Divider />}
            </View>
          ))}
        </Card>

        <Button title="Sign out" variant="outline" icon="log-out" onPress={async () => { await signOut(); router.replace("/(auth)/welcome"); }} testID="driver-signout" />

        <DeleteAccountCard onDelete={deleteDriverAccount} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  name: { fontFamily: fonts.heading, fontSize: 18, color: colors.text },
  meta: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: 3 },
  pending: { fontFamily: fonts.medium, fontSize: 12, color: colors.warning, marginTop: spacing.md, lineHeight: 17 },
  rejected: { fontFamily: fonts.medium, fontSize: 12, color: colors.error, marginTop: spacing.md, lineHeight: 17 },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 15, color: colors.text, marginBottom: spacing.md },
  docRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.sm },
  docText: { fontFamily: fonts.medium, fontSize: 13, color: colors.text, flex: 1 },
});
