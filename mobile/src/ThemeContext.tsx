// Theme provider: loads appearance (light/dark, text size, colors) from storage
// and updates every screen at once when the student changes it.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

import { loadAppearance, saveAppearance } from "./storage";
import { buildTheme, DEFAULT_APPEARANCE, type Appearance, type Theme } from "./theme";

interface ThemeContextValue {
  appearance: Appearance;
  theme: Theme;
  setAppearance: (next: Appearance) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [appearance, setAppearanceState] = useState<Appearance>(DEFAULT_APPEARANCE);

  useEffect(() => {
    let cancelled = false;
    loadAppearance()
      .then((stored) => {
        if (!cancelled && stored) setAppearanceState(stored);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const setAppearance = useCallback((next: Appearance): void => {
    setAppearanceState(next);
    void saveAppearance(next).catch(() => undefined);
  }, []);

  const theme = useMemo(
    () => buildTheme(appearance, systemScheme === "dark"),
    [appearance, systemScheme]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ appearance, theme, setAppearance }),
    [appearance, theme, setAppearance]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider.");
  return value;
}

/** Build memoized StyleSheet styles from the active theme. */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const { theme } = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
