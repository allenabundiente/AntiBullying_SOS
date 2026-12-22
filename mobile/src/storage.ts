// Secure storage for the student's settings (PIN, label, contact numbers).

import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { Appearance, ColorPalette, TextSize, ThemeMode } from "./theme";
import type { UserSettings } from "./types";

// Native builds keep data in Keychain / Android Keystore. The browser preview
// falls back to localStorage because SecureStore is not available on web.
const IS_WEB = Platform.OS === "web";

async function readStored(key: string): Promise<string | null> {
  if (IS_WEB) {
    try {
      return globalThis.localStorage ? globalThis.localStorage.getItem(key) : null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function writeStored(key: string, value: string): Promise<void> {
  if (IS_WEB) {
    if (!globalThis.localStorage) throw new Error("Browser storage is not available.");
    globalThis.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeStored(key: string): Promise<void> {
  if (IS_WEB) {
    if (!globalThis.localStorage) return;
    globalThis.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

const SETTINGS_KEY = "bullying_sos_settings_v1";
const DEVICE_ID_KEY = "bullying_sos_device_id_v1";
const APPEARANCE_KEY = "bullying_sos_appearance_v1";
const STUDENT_TOKEN_KEY = "bullying_sos_student_token_v1";
const CHAT_WARNING_KEY = "bullying_sos_chat_warning_seen_v1";

export const PIN_PATTERN = /^\d{4,8}$/;
export const EMPTY_SETTINGS: UserSettings = {
  pin: "",
  label: "",
  trustedContact: "",
  campusSecurity: "",
  barangayDesk: "",
  studentId: "",
};

function isString(value: unknown): value is string {
  return typeof value === "string";
}

/** Check that a settings object is complete enough to start an SOS. */
export function isCompleteSettings(value: UserSettings): boolean {
  return PIN_PATTERN.test(value.pin) && value.label.trim().length > 0;
}

function parseSettings(raw: string): UserSettings | null {
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return null;
    const record = data as Record<string, unknown>;
    const settings: UserSettings = {
      pin: isString(record.pin) ? record.pin : "",
      label: isString(record.label) ? record.label : "",
      trustedContact: isString(record.trustedContact) ? record.trustedContact : "",
      campusSecurity: isString(record.campusSecurity) ? record.campusSecurity : "",
      barangayDesk: isString(record.barangayDesk) ? record.barangayDesk : "",
      studentId: isString(record.studentId) ? record.studentId : "",
    };
    return isCompleteSettings(settings) ? settings : null;
  } catch {
    return null;
  }
}

/** Load settings from SecureStore. Returns null on first run or when storage fails. */
export async function loadSettings(): Promise<UserSettings | null> {
  try {
    const raw = await readStored(SETTINGS_KEY);
    if (!raw) return null;
    return parseSettings(raw);
  } catch {
    return null;
  }
}

/** Save settings to SecureStore. Throws when the device storage is unavailable. */
export async function saveSettings(settings: UserSettings): Promise<void> {
  await writeStored(SETTINGS_KEY, JSON.stringify(settings));
}

/** Remove the student's profile and PIN from this phone (log out). */
export async function clearSettings(): Promise<void> {
  try {
    await removeStored(SETTINGS_KEY);
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

/** Save the short-lived student session token from student login. */
export async function saveStudentToken(token: string): Promise<void> {
  try {
    await writeStored(STUDENT_TOKEN_KEY, token);
  } catch {
    // The app still works without the token on this phone.
  }
}

/** Read the saved student session token, if any. */
export async function loadStudentToken(): Promise<string | null> {
  try {
    return await readStored(STUDENT_TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Remove the saved student session token. */
export async function clearStudentToken(): Promise<void> {
  try {
    await removeStored(STUDENT_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/** True after the student has seen the full SOS Buddy warning once. */
export async function loadChatWarningSeen(): Promise<boolean> {
  try {
    const raw = await readStored(CHAT_WARNING_KEY);
    return raw === "1";
  } catch {
    return false;
  }
}

/** Remember that the full SOS Buddy warning was shown once. */
export async function markChatWarningSeen(): Promise<void> {
  try {
    await writeStored(CHAT_WARNING_KEY, "1");
  } catch {
    // ignore
  }
}

const THEME_MODES: ThemeMode[] = ["system", "light", "dark"];
const TEXT_SIZES: TextSize[] = ["normal", "large", "xlarge"];
const PALETTES: ColorPalette[] = ["standard", "redGreen", "blueYellow"];

/** Load the saved appearance. Falls back to system theme, normal text, standard colors. */
export async function loadAppearance(): Promise<Appearance | null> {
  try {
    const raw = await readStored(APPEARANCE_KEY);
    if (!raw) return null;
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return null;
    const record = data as Record<string, unknown>;
    const mode = THEME_MODES.find((item) => item === record.mode);
    const textSize = TEXT_SIZES.find((item) => item === record.textSize);
    const palette = PALETTES.find((item) => item === record.palette);
    if (!mode || !textSize || !palette) return null;
    return { mode, textSize, palette };
  } catch {
    return null;
  }
}

/** Save appearance settings on this phone. Throws when storage is unavailable. */
export async function saveAppearance(appearance: Appearance): Promise<void> {
  await writeStored(APPEARANCE_KEY, JSON.stringify(appearance));
}

let cachedDeviceId: string | null = null;

function randomId(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID().replace(/-/g, "");
  }
  let id = "";
  for (let i = 0; i < 4; i += 1) {
    id += Math.floor(Math.random() * 0xffffffff)
      .toString(16)
      .padStart(8, "0");
  }
  return id;
}

/** Stable random ID for this install. Lets the server rate-limit each phone. */
export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const stored = await readStored(DEVICE_ID_KEY);
    if (stored && stored.length >= 8) {
      cachedDeviceId = stored;
      return stored;
    }
  } catch {
    // Fall through to a session-only ID when secure storage is unavailable.
  }
  const created = randomId();
  cachedDeviceId = created;
  try {
    await writeStored(DEVICE_ID_KEY, created);
  } catch {
    // Keep the session-only ID.
  }
  return created;
}
