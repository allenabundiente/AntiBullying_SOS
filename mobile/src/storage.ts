// Secure storage for the student's settings (PIN, label, contact numbers).

import * as SecureStore from "expo-secure-store";

import type { UserSettings } from "./types";

const SETTINGS_KEY = "bullying_sos_settings_v1";

export const PIN_PATTERN = /^\d{4,8}$/;
export const EMPTY_SETTINGS: UserSettings = {
  pin: "",
  label: "",
  trustedContact: "",
  campusSecurity: "",
  barangayDesk: "",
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
    };
    return isCompleteSettings(settings) ? settings : null;
  } catch {
    return null;
  }
}

/** Load settings from SecureStore. Returns null on first run or when storage fails. */
export async function loadSettings(): Promise<UserSettings | null> {
  try {
    const raw = await SecureStore.getItemAsync(SETTINGS_KEY);
    if (!raw) return null;
    return parseSettings(raw);
  } catch {
    return null;
  }
}

/** Save settings to SecureStore. Throws when the device storage is unavailable. */
export async function saveSettings(settings: UserSettings): Promise<void> {
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(settings));
}
