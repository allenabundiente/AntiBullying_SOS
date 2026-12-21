// Shared colors and spacing so every screen looks the same.

export const colors = {
  background: "#f8fafc",
  card: "#ffffff",
  border: "#cbd5e1",
  text: "#0f172a",
  muted: "#475569",
  faint: "#64748b",
  bannerBg: "#fde68a",
  bannerText: "#422006",
  silent: "#d97706",
  silentDark: "#92400e",
  alarm: "#dc2626",
  alarmDark: "#991b1b",
  neutral: "#1e293b",
  drill: "#0369a1",
  drillBg: "#e0f2fe",
  drillText: "#075985",
  success: "#15803d",
  successBg: "#dcfce7",
  warningBg: "#fef3c7",
  warningText: "#78350f",
  errorBg: "#fee2e2",
  errorText: "#991b1b",
  white: "#ffffff",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

/** Build an OpenStreetMap link with a marker pin. */
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;
}
