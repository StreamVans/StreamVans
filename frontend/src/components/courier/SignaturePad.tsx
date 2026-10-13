import React, { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors, fonts, radius, spacing } from "@/src/theme/theme";

const H = 170;

/** Finger-drawn signature. Emits SVG path strings (stored as proof of delivery, rendered anywhere). */
export function SignaturePad({ paths, onChange, testID }: { paths: string[]; onChange: (paths: string[]) => void; testID?: string }) {
  const [current, setCurrent] = useState<string>("");
  const currentRef = useRef("");
  const pathsRef = useRef(paths);
  pathsRef.current = paths;

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        currentRef.current = `M${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        setCurrent(currentRef.current);
      },
      onPanResponderMove: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        currentRef.current += ` L${locationX.toFixed(1)} ${locationY.toFixed(1)}`;
        setCurrent(currentRef.current);
      },
      onPanResponderRelease: () => {
        if (currentRef.current) {
          const next = [...pathsRef.current, currentRef.current.includes("L") ? currentRef.current : currentRef.current + " l0.5 0.5"];
          onChange(next);
        }
        currentRef.current = "";
        setCurrent("");
      },
    }),
  ).current;

  const empty = paths.length === 0 && !current;
  return (
    <View style={styles.wrap} testID={testID}>
      <View style={styles.pad} {...responder.panHandlers}>
        <Svg width="100%" height={H}>
          {paths.map((d, i) => <Path key={i} d={d} stroke={colors.brandDark} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
          {current ? <Path d={current} stroke={colors.brandDark} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
        </Svg>
        {empty ? <Text style={styles.placeholder} pointerEvents="none">Sign here</Text> : null}
        <View style={styles.line} pointerEvents="none" />
      </View>
      <Pressable onPress={() => onChange([])} style={styles.clear} hitSlop={8} testID="signature-clear">
        <Text style={styles.clearText}>Clear</Text>
      </Pressable>
    </View>
  );
}

/** Read-only rendering of a stored signature. */
export function SignatureView({ paths, height = 110 }: { paths: string[]; height?: number }) {
  if (!paths?.length) return null;
  return (
    <View style={[styles.view, { height }]}>
      <Svg width="100%" height={height} viewBox={`0 0 340 ${H}`} preserveAspectRatio="xMidYMid meet">
        {paths.map((d, i) => <Path key={i} d={d} stroke={colors.brandDark} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "relative" },
  pad: { height: H, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden" },
  placeholder: { position: "absolute", top: H / 2 - 10, left: 0, right: 0, textAlign: "center", fontFamily: fonts.medium, color: colors.textMuted, fontSize: 14 },
  line: { position: "absolute", left: 20, right: 20, bottom: 28, height: 1, backgroundColor: colors.divider },
  clear: { position: "absolute", top: 8, right: 10, backgroundColor: colors.surfaceSubtle, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  clearText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary },
  view: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, overflow: "hidden" },
});
