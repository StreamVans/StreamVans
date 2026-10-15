import React from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { pickImage, takePhoto } from "@/src/utils/pickImage";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

/**
 * Photo thumbnails + "Camera" / "Library" tiles shared by POD, damage reports and incidents.
 * Library opens the system Photo Picker (Android) / PHPicker (iOS) — no storage permission.
 */
export function PhotoAttach({ photos, onChange, max = 1, testID = "photo" }: {
  photos: string[];
  onChange: (next: string[]) => void;
  max?: number;
  testID?: string;
}) {
  const add = async (fromCamera: boolean) => {
    const uri = fromCamera ? await takePhoto() : await pickImage();
    if (uri) onChange([...photos, uri].slice(0, max));
  };
  return (
    <View style={styles.row}>
      {photos.map((uri, i) => (
        <View key={i} style={styles.thumbWrap}>
          <Image source={{ uri }} style={styles.thumb} />
          <Pressable onPress={() => onChange(photos.filter((_, j) => j !== i))} style={styles.thumbX} hitSlop={6} accessibilityRole="button" accessibilityLabel="Remove photo" testID={`${testID}-remove-${i}`}>
            <Ionicons name="close" size={12} color={colors.onBrand} />
          </Pressable>
        </View>
      ))}
      {photos.length < max ? (
        <>
          {Platform.OS !== "web" ? (
            <Pressable onPress={() => add(true)} style={styles.add} accessibilityRole="button" accessibilityLabel="Take a photo" testID={`${testID}-take-photo`}>
              <Ionicons name="camera" size={22} color={colors.brand} />
              <Text style={styles.addText}>Camera</Text>
            </Pressable>
          ) : null}
          <Pressable onPress={() => add(false)} style={styles.add} accessibilityRole="button" accessibilityLabel="Choose a photo" testID={`${testID}-pick-photo`}>
            <Ionicons name="images" size={22} color={colors.brand} />
            <Text style={styles.addText}>Library</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  thumbWrap: { width: 64, height: 64, borderRadius: radius.md, overflow: "hidden" },
  thumb: { width: 64, height: 64 },
  thumbX: { position: "absolute", top: 3, right: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center" },
  add: { width: 64, height: 64, borderRadius: radius.md, borderWidth: 1, borderColor: colors.brandTintBorder, backgroundColor: colors.brandTint, alignItems: "center", justifyContent: "center", gap: 2 },
  addText: { fontFamily: fonts.medium, fontSize: 11, color: colors.brand },
});
