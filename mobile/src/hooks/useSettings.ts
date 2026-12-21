// Load and save the student's settings from SecureStore.

import { useCallback, useEffect, useState } from "react";

import { loadSettings, saveSettings } from "../storage";
import type { UserSettings } from "../types";

export interface SettingsState {
  settings: UserSettings | null;
  loading: boolean;
  save: (next: UserSettings) => Promise<void>;
}

export function useSettings(): SettingsState {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadSettings()
      .then((stored) => {
        if (!cancelled) setSettings(stored);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = useCallback(async (next: UserSettings): Promise<void> => {
    await saveSettings(next);
    setSettings(next);
  }, []);

  return { settings, loading, save };
}
