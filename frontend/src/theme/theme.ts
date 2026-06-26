// StreamVans theme — derived from streamvans.com brand (royal blue + navy,
// with green = positive/confirm and orange = driver/secondary accents).

export const colors = {
  // Brand (the website "Vans" blue + navy)
  brand: "#1763C6",
  brandDeep: "#0F4FA6",
  brandDark: "#0A2540",
  brandNavy: "#0E2E52",
  brandTint: "#E8F1FC",
  brandTintBorder: "#CFE0F7",
  onBrand: "#FFFFFF",

  // Accents
  success: "#16A34A",
  successTint: "#E6F6EC",
  onSuccess: "#FFFFFF",
  accent: "#F97316", // orange — driver / "Become a Driver"
  accentDeep: "#EA6A0A",
  accentTint: "#FEF0E6",
  onAccent: "#FFFFFF",
  warning: "#F59E0B",
  warningTint: "#FEF6E7",
  error: "#DC2626",
  errorTint: "#FDECEC",

  // Surfaces
  surface: "#FFFFFF",
  bg: "#F4F6F9",
  surfaceSubtle: "#EEF2F7",
  card: "#FFFFFF",

  // Text
  text: "#0F2238",
  textSecondary: "#52647A",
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
  hero: ["#13407E", "#0A2540"] as const,
  brand: ["#2E78D6", "#1763C6"] as const,
  navy: ["#0E2E52", "#0A2540"] as const,
  scrim: ["transparent", "rgba(10,37,64,0.85)"] as const,
  driver: ["#FB8C3C", "#EA6A0A"] as const,
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

export const radius = { sm: 8, md: 12, lg: 16, xl: 20, pill: 999 };

export const fonts = {
  display: "Jakarta-Bold",
  displaySemi: "Jakarta-SemiBold",
  heading: "Jakarta-SemiBold",
  regular: "Geist-Regular",
  medium: "Geist-Medium",
  semibold: "Geist-SemiBold",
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
