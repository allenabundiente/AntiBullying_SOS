// Shared colors, spacing, type, radius, glass tokens, and theme builders.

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

/** Base font sizes. Pass each value through theme.font() to apply the text size. */
export const type = {
  caption: 12,
  small: 13,
  body: 15,
  label: 14,
  subtitle: 16,
  title: 20,
  heading: 26,
  display: 34,
} as const;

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
  /** Frosted glass surface color (translucent, readable on its own). */
  glass: string;
  glassStrong: string;
  /** Thin light border on glass surfaces. */
  glassBorder: string;
  /** Thin dark/light hairline for definition on bright backgrounds. */
  hairline: string;
  shadow: string;
  gradient: [string, string, string];
  glowA: string;
  glowB: string;
  inputBg: string;
  scrim: string;
  navPill: string;
  /** Dim, calm surface for the Silent SOS control. */
  calmBg: string;
  calmBorder: string;
  calmText: string;
  /** Soft tint behind the alarm control. */
  alarmGlow: string;
  silentGlow: string;
}

interface BaseColors {
  light: ThemeColors;
  dark: ThemeColors;
}

const LIGHT_BASE: ThemeColors = {
  background: "#eef3fb",
  card: "rgba(255,255,255,0.78)",
  border: "#cbd5e1",
  text: "#0f172a",
  muted: "#475569",
  faint: "#5b6b82",
  bannerBg: "rgba(253,230,138,0.94)",
  bannerText: "#422006",
  bannerBorder: "rgba(217,119,6,0.65)",
  silent: "#b45309",
  alarm: "#dc2626",
  neutral: "#1e293b",
  drill: "#0369a1",
  drillBg: "rgba(224,242,254,0.85)",
  drillText: "#075985",
  drillBorder: "rgba(125,211,252,0.9)",
  success: "#15803d",
  warningBg: "rgba(254,243,199,0.88)",
  warningText: "#78350f",
  warningBorder: "rgba(251,191,36,0.85)",
  errorBg: "rgba(254,226,226,0.88)",
  errorText: "#991b1b",
  errorBorder: "rgba(252,165,165,0.9)",
  white: "#ffffff",
  onAccent: "#ffffff",
  onAccentMuted: "rgba(255,255,255,0.94)",
  glass: "rgba(255,255,255,0.74)",
  glassStrong: "rgba(255,255,255,0.9)",
  glassBorder: "rgba(255,255,255,0.92)",
  hairline: "rgba(15,23,42,0.10)",
  shadow: "rgba(15,23,42,0.16)",
  gradient: ["#e7f0ff", "#f5f7fc", "#e4f5fa"],
  glowA: "rgba(59,130,246,0.20)",
  glowB: "rgba(14,165,233,0.16)",
  inputBg: "rgba(255,255,255,0.86)",
  scrim: "rgba(15,23,42,0.38)",
  navPill: "rgba(15,23,42,0.82)",
  calmBg: "rgba(51,65,85,0.22)",
  calmBorder: "rgba(71,85,105,0.55)",
  calmText: "#1e293b",
  alarmGlow: "rgba(220,38,38,0.28)",
  silentGlow: "rgba(180,83,9,0.18)",
};

const DARK_BASE: ThemeColors = {
  background: "#0b1220",
  card: "rgba(20,31,50,0.74)",
  border: "#334155",
  text: "#f1f5f9",
  muted: "#cbd5e1",
  faint: "#94a3b8",
  bannerBg: "rgba(120,53,15,0.94)",
  bannerText: "#fef3c7",
  bannerBorder: "rgba(245,158,11,0.6)",
  silent: "#c2410c",
  alarm: "#dc2626",
  neutral: "#334155",
  drill: "#0369a1",
  drillBg: "rgba(8,47,73,0.8)",
  drillText: "#bae6fd",
  drillBorder: "rgba(14,165,233,0.7)",
  success: "#2dd4bf",
  warningBg: "rgba(59,37,6,0.82)",
  warningText: "#fde68a",
  warningBorder: "rgba(180,83,9,0.85)",
  errorBg: "rgba(63,13,13,0.82)",
  errorText: "#fecaca",
  errorBorder: "rgba(185,28,28,0.85)",
  white: "#ffffff",
  onAccent: "#ffffff",
  onAccentMuted: "rgba(255,255,255,0.94)",
  glass: "rgba(17,27,45,0.72)",
  glassStrong: "rgba(17,27,45,0.9)",
  glassBorder: "rgba(255,255,255,0.16)",
  hairline: "rgba(255,255,255,0.12)",
  shadow: "rgba(0,0,0,0.5)",
  gradient: ["#070d1a", "#101a2f", "#0a1a2b"],
  glowA: "rgba(56,189,248,0.16)",
  glowB: "rgba(99,102,241,0.16)",
  inputBg: "rgba(15,24,42,0.82)",
  scrim: "rgba(2,6,15,0.6)",
  navPill: "rgba(241,245,249,0.16)",
  calmBg: "rgba(148,163,184,0.14)",
  calmBorder: "rgba(148,163,184,0.35)",
  calmText: "#e2e8f0",
  alarmGlow: "rgba(220,38,38,0.32)",
  silentGlow: "rgba(194,65,12,0.22)",
};

// Red-green safe: blue for Silent SOS, orange for Loud Alarm. Labels also differ.
const RED_GREEN_LIGHT: Partial<ThemeColors> = {
  silent: "#1d4ed8",
  alarm: "#c2410c",
  drill: "#6d28d9",
  drillBg: "rgba(237,233,254,0.85)",
  drillText: "#4c1d95",
  drillBorder: "rgba(196,181,253,0.9)",
  success: "#0f766e",
  warningBg: "rgba(254,243,199,0.88)",
  warningText: "#78350f",
  warningBorder: "rgba(217,119,6,0.85)",
  errorBg: "rgba(255,237,213,0.88)",
  errorText: "#9a3412",
  errorBorder: "rgba(253,186,116,0.9)",
  alarmGlow: "rgba(194,65,12,0.28)",
  silentGlow: "rgba(29,78,216,0.20)",
};

const RED_GREEN_DARK: Partial<ThemeColors> = {
  silent: "#2563eb",
  alarm: "#c2410c",
  drill: "#7c3aed",
  drillBg: "rgba(46,16,101,0.8)",
  drillText: "#ddd6fe",
  drillBorder: "rgba(139,92,246,0.75)",
  success: "#2dd4bf",
  warningBg: "rgba(59,37,6,0.82)",
  warningText: "#fde68a",
  warningBorder: "rgba(180,83,9,0.85)",
  errorBg: "rgba(67,20,7,0.82)",
  errorText: "#fed7aa",
  errorBorder: "rgba(194,65,12,0.85)",
  alarmGlow: "rgba(194,65,12,0.32)",
  silentGlow: "rgba(37,99,235,0.24)",
};

// Blue-yellow safe: purple for Silent SOS, rose for Loud Alarm. Labels also differ.
const BLUE_YELLOW_LIGHT: Partial<ThemeColors> = {
  silent: "#6d28d9",
  alarm: "#be123c",
  drill: "#0e7490",
  drillBg: "rgba(207,250,254,0.85)",
  drillText: "#155e75",
  drillBorder: "rgba(103,232,249,0.9)",
  success: "#0f766e",
  warningBg: "rgba(237,233,254,0.88)",
  warningText: "#4c1d95",
  warningBorder: "rgba(167,139,250,0.85)",
  errorBg: "rgba(255,228,230,0.88)",
  errorText: "#9f1239",
  errorBorder: "rgba(253,164,175,0.9)",
  alarmGlow: "rgba(190,18,60,0.28)",
  silentGlow: "rgba(109,40,217,0.20)",
};

const BLUE_YELLOW_DARK: Partial<ThemeColors> = {
  silent: "#7c3aed",
  alarm: "#be123c",
  drill: "#0891b2",
  drillBg: "rgba(8,51,68,0.8)",
  drillText: "#a5f3fc",
  drillBorder: "rgba(6,182,212,0.7)",
  success: "#2dd4bf",
  warningBg: "rgba(46,16,101,0.82)",
  warningText: "#ede9fe",
  warningBorder: "rgba(139,92,246,0.85)",
  errorBg: "rgba(76,5,25,0.82)",
  errorText: "#fecdd3",
  errorBorder: "rgba(190,18,60,0.85)",
  alarmGlow: "rgba(190,18,60,0.32)",
  silentGlow: "rgba(124,58,237,0.24)",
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
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

/** Max width for centered student content on tablet and desktop. */
export const CONTENT_MAX_WIDTH = 720;

/** Duration for short UI animations. Returns 0 when reduced motion is on. */
export function motion(reducedMotion: boolean, ms: number): number {
  return reducedMotion ? 0 : ms;
}

/** Build an OpenStreetMap link with a marker pin. */
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}
