// StreamVans theme — synced with the live streamvans.com palette (sampled
// June 2026): Book Now blue #075AA5, Post a Job blue #0277D6, CTA green
// #059669, driver orange #F97316, navy #12213A, grey background #F8F9FA.

export const colors = {
  // Brand (website blues)
  brand: "#075AA5",
  brandDeep: "#054377",
  brandBright: "#0277D6",
  brandDark: "#12213A",
  brandNavy: "#0E2E52",
  brandTint: "#E6F0FA",
  brandTintBorder: "#C9DFF3",
  onBrand: "#FFFFFF",

  // Accents
  success: "#059669", // website CTA green (Get Instant Quotes / Accept)
  successTint: "#E3F3ED",
  onSuccess: "#FFFFFF",
  accent: "#F97316", // website orange — driver / "Become a Driver"
  accentDeep: "#EA6A0A",
  accentTint: "#FEF0E6",
  onAccent: "#FFFFFF",
  warning: "#F9A825",
  warningTint: "#FEF6E4",
  error: "#D32F2F",
  errorTint: "#FCEAEA",

  // Surfaces
  surface: "#FFFFFF",
  bg: "#F8F9FA",
  surfaceSubtle: "#EEF2F7",
  card: "#FFFFFF",

  // Text
  text: "#12213A",
  textSecondary: "#5F6368",
  textMuted: "#8A99AC",

  // Lines
  border: "#E6EBF1",
  borderStrong: "#CBD5E1",
  divider: "#EEF2F7",

  white: "#FFFFFF",
  black: "#000000",
  star: "#F5A623",
};

export const gradients = {
  hero: ["#164A9E", "#0E2E52"] as const,
  brand: ["#0E6DC2", "#075AA5"] as const,
  navy: ["#12335F", "#0E2E52"] as const,
  scrim: ["transparent", "rgba(14,46,82,0.85)"] as const,
  driver: ["#FB8C3C", "#EA6A0A"] as const,
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

export const fonts = {
  display: "Inter-Bold",
  displaySemi: "Inter-SemiBold",
  heading: "Inter-SemiBold",
  regular: "Inter-Regular",
  medium: "Inter-Medium",
  semibold: "Inter-SemiBold",
};

export const fontSize = { xs: 11, sm: 13, base: 15, md: 16, lg: 18, xl: 22, xxl: 28, xxxl: 34 };

export const shadow = {
  card: {
    shadowColor: "#0A2540",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 3,
  },
  soft: {
    shadowColor: "#0A2540",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  lifted: {
    shadowColor: "#0A2540",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 8,
  },
};

export const theme = { colors, gradients, spacing, radius, fonts, fontSize, shadow };
export default theme;
