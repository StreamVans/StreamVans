import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Ionicons from "@react-native-vector-icons/ionicons";
import { Card, Chip, ChipRow, SectionTitle } from "@/src/components/ui";
import { useSiteContent } from "@/src/hooks/use-site-content";
import { ContactRow } from "@/src/components/WhatsAppBar";
import { colors, fonts, spacing } from "@/src/theme/theme";

const FALLBACK_FAQS = [
  { q: "How do instant quotes work?", a: "Pick a service and package in Book — the price calculates instantly with a full VAT breakdown before you confirm anything." },
  { q: "How do driver quotes (bids) work?", a: "Post a job with your pickup, drop-off and items. Verified drivers send competing quotes — compare their price, rating and reviews, then accept the one you like." },
  { q: "Is my payment protected?", a: "Yes. When you accept a quote you pay securely by card (Stripe) and the money is held in escrow. The driver is only paid out after you confirm the job is complete." },
  { q: "Can I cancel a booking or job?", a: "Yes — open the job and tap Cancel. If you already paid, the escrow payment is flagged for refund and our team processes it." },
  { q: "How do drivers get verified?", a: "Drivers upload their driving licence, right-to-work, insurance and vehicle photos. Our staff review every document before bidding is unlocked." },
  { q: "When do drivers get paid?", a: "Once the customer confirms completion, the payout (minus a 5% platform fee) is released — instantly to Stripe if payouts are set up, otherwise by manual transfer." },
];

/** Help & Support — FAQ accordion (live from streamvans.com) + direct contact options. */
export function SupportContent() {
  const [open, setOpen] = useState<string | null>("g0");
  const [group, setGroup] = useState<string>("general");
  const { faqs, services, fromWebsite } = useSiteContent();
  const groups = fromWebsite
    ? [{ key: "general", label: "General", items: faqs.default }, ...services
        .filter((s) => faqs.byService[s.key]?.length)
        .map((s) => ({ key: s.key, label: s.title, items: faqs.byService[s.key].filter((f) => !faqs.default.some((d) => d.q === f.q)) }))]
    : [{ key: "general", label: "General", items: FALLBACK_FAQS }];
  const current = groups.find((g) => g.key === group) || groups[0];
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
      <SectionTitle title="Frequently asked questions" />
      {groups.length > 1 && (
        <ChipRow>
          {groups.map((g) => <Chip key={g.key} label={g.label} active={current.key === g.key} onPress={() => { setGroup(g.key); setOpen(null); }} testID={`faq-group-${g.key}`} />)}
        </ChipRow>
      )}
      {current.items.map((f, i) => {
        const id = `${current.key}${i}`;
        return (
          <Card key={id} flat style={{ marginBottom: spacing.sm }}>
            <Pressable onPress={() => setOpen(open === id ? null : id)} style={styles.qRow} testID={`faq-${i}`}>
              <Text style={styles.q}>{f.q}</Text>
              <Ionicons name={open === id ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
            </Pressable>
            {open === id && <Text style={styles.a}>{f.a}</Text>}
          </Card>
        );
      })}
      <View style={{ marginTop: spacing.lg }}>
        <SectionTitle title="Still need help?" />
      </View>
      <Card>
        <Text style={styles.contactNote}>Our Dundee team is available 7 days a week.</Text>
        <ContactRow />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  qRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  q: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text, flex: 1 },
  a: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginTop: spacing.sm, lineHeight: 19 },
  contactNote: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md },
});
