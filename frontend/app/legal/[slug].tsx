import { useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenHeader } from "@/src/components/Header";
import { Card } from "@/src/components/ui";
import { getLegal } from "@/src/constants/legal";
import { COMPANY } from "@/src/constants/company";
import { colors, fonts, fontSize, spacing } from "@/src/theme/theme";

// Shared in-app legal viewer — reachable from any role group via /legal/<slug>.
export default function LegalScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const doc = getLegal(slug || "");

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title={doc?.title || "Legal"} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}>
        {doc ? (
          <>
            <Text style={styles.updated}>{doc.updated}</Text>
            {doc.sections.map((s) => (
              <Card key={s.heading}>
                <Text style={styles.heading}>{s.heading}</Text>
                <Text style={styles.body}>{s.body}</Text>
              </Card>
            ))}
            <Text style={styles.footer}>Questions? Contact us at {COMPANY.email}.</Text>
          </>
        ) : (
          <Text style={styles.body}>Document not found.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  updated: { fontFamily: fonts.medium, fontSize: 13, color: colors.textMuted },
  heading: { fontFamily: fonts.heading, fontSize: fontSize.md, color: colors.text, marginBottom: spacing.sm },
  body: { fontFamily: fonts.regular, fontSize: 14, color: colors.textSecondary, lineHeight: 22 },
  footer: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted, marginTop: spacing.sm },
});
