// Shared colors, spacing, text scaling, and theme builders.

export type ThemeMode = "system" | "light" | "dark";
export type TextSize = "normal" | "large" | "xlarge";
export type ColorPalette = "standard" | "redGreen" | "blueYellow";

export interface Appearance {
  mode: ThemeMode;
  textSize: TextSize;
  palette: ColorPalette;
}

export const DEFAULT_APPEARANCE: Appearance = {
  mode: "system",
  textSize: "normal",
  palette: "standard",
};

export const TEXT_SCALE: Record<TextSize, number> = {
  normal: 1,
  large: 1.15,
  xlarge: 1.3,
};

export interface ThemeColors {
  background: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  bannerBg: string;
  bannerText: string;
  bannerBorder: string;
  silent: string;
  alarm: string;
  neutral: string;
  drill: string;
  drillBg: string;
  drillText: string;
  drillBorder: string;
  success: string;
  warningBg: string;
  warningText: string;
  warningBorder: string;
  errorBg: string;
  errorText: string;
  errorBorder: string;
  white: string;
  onAccent: string;
  onAccentMuted: string;
}

interface BaseColors {
  light: ThemeColors;
  dark: ThemeColors;
}

const LIGHT_BASE: ThemeColors = {
  background: "#f1f5f9",
  card: "#ffffff",
  border: "#cbd5e1",
  text: "#0f172a",
  muted: "#475569",
  faint: "#64748b",
  bannerBg: "#fde68a",
  bannerText: "#422006",
  bannerBorder: "#d97706",
  silent: "#b45309",
  alarm: "#dc2626",
  neutral: "#1e293b",
  drill: "#0369a1",
  drillBg: "#e0f2fe",
  drillText: "#075985",
  drillBorder: "#7dd3fc",
  success: "#15803d",
  warningBg: "#fef3c7",
  warningText: "#78350f",
  warningBorder: "#fbbf24",
  errorBg: "#fee2e2",
  errorText: "#991b1b",
  errorBorder: "#fca5a5",
  white: "#ffffff",
  onAccent: "#ffffff",
  onAccentMuted: "rgba(255,255,255,0.92)",
};

const DARK_BASE: ThemeColors = {
  background: "#0b1220",
  card: "#151f32",
  border: "#334155",
  text: "#f1f5f9",
  muted: "#cbd5e1",
  faint: "#94a3b8",
  bannerBg: "#78350f",
  bannerText: "#fef3c7",
  bannerBorder: "#f59e0b",
  silent: "#c2410c",
  alarm: "#dc2626",
  neutral: "#475569",
  drill: "#0369a1",
  drillBg: "#082f49",
  drillText: "#bae6fd",
  drillBorder: "#0ea5e9",
  success: "#2dd4bf",
  warningBg: "#3b2506",
  warningText: "#fde68a",
  warningBorder: "#b45309",
  errorBg: "#3f0d0d",
  errorText: "#fecaca",
  errorBorder: "#b91c1c",
  white: "#ffffff",
  onAccent: "#ffffff",
  onAccentMuted: "rgba(255,255,255,0.92)",
};

// Red-green safe: blue for Silent SOS, orange for Loud Alarm. Labels also differ.
const RED_GREEN_LIGHT: Partial<ThemeColors> = {
  silent: "#1d4ed8",
  alarm: "#c2410c",
  drill: "#6d28d9",
  drillBg: "#ede9fe",
  drillText: "#4c1d95",
  drillBorder: "#c4b5fd",
  success: "#0f766e",
  warningBg: "#fef3c7",
  warningText: "#78350f",
  warningBorder: "#d97706",
  errorBg: "#ffedd5",
  errorText: "#9a3412",
  errorBorder: "#fdba74",
};

const RED_GREEN_DARK: Partial<ThemeColors> = {
  silent: "#2563eb",
  alarm: "#c2410c",
  drill: "#7c3aed",
  drillBg: "#2e1065",
  drillText: "#ddd6fe",
  drillBorder: "#8b5cf6",
  success: "#2dd4bf",
  warningBg: "#3b2506",
  warningText: "#fde68a",
  warningBorder: "#b45309",
  errorBg: "#431407",
  errorText: "#fed7aa",
  errorBorder: "#c2410c",
};

// Blue-yellow safe: purple for Silent SOS, rose for Loud Alarm. Labels also differ.
const BLUE_YELLOW_LIGHT: Partial<ThemeColors> = {
  silent: "#6d28d9",
  alarm: "#be123c",
  drill: "#0e7490",
  drillBg: "#cffafe",
  drillText: "#155e75",
  drillBorder: "#67e8f9",
  success: "#0f766e",
  warningBg: "#ede9fe",
  warningText: "#4c1d95",
  warningBorder: "#a78bfa",
  errorBg: "#ffe4e6",
  errorText: "#9f1239",
  errorBorder: "#fda4af",
};

const BLUE_YELLOW_DARK: Partial<ThemeColors> = {
  silent: "#7c3aed",
  alarm: "#be123c",
  drill: "#0891b2",
  drillBg: "#083344",
  drillText: "#a5f3fc",
  drillBorder: "#06b6d4",
  success: "#2dd4bf",
  warningBg: "#2e1065",
  warningText: "#ede9fe",
  warningBorder: "#8b5cf6",
  errorBg: "#4c0519",
  errorText: "#fecdd3",
  errorBorder: "#be123c",
};

const PALETTES: Record<ColorPalette, { light: Partial<ThemeColors>; dark: Partial<ThemeColors> }> = {
  standard: { light: {}, dark: {} },
  redGreen: { light: RED_GREEN_LIGHT, dark: RED_GREEN_DARK },
  blueYellow: { light: BLUE_YELLOW_LIGHT, dark: BLUE_YELLOW_DARK },
};

function paletteColors(palette: ColorPalette, isDark: boolean): ThemeColors {
  const base: BaseColors = { light: LIGHT_BASE, dark: DARK_BASE };
  const colors = isDark ? base.dark : base.light;
  const overrides = isDark ? PALETTES[palette].dark : PALETTES[palette].light;
  return { ...colors, ...overrides };
}

export interface Theme {
  isDark: boolean;
  colors: ThemeColors;
  scale: number;
  /** Scale a font size or line height for the chosen text size. */
  font: (size: number) => number;
}

export function buildTheme(appearance: Appearance, systemDark: boolean): Theme {
  const isDark = appearance.mode === "dark" || (appearance.mode === "system" && systemDark);
  const scale = TEXT_SCALE[appearance.textSize];
  return {
    isDark,
    colors: paletteColors(appearance.palette, isDark),
    scale,
    font: (size: number): number => Math.round(size * scale),
  };
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 18,
  pill: 999,
} as const;

/** Build an OpenStreetMap link with a marker pin. */
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}
