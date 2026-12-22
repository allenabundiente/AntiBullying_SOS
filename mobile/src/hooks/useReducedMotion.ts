// Tracks the phone's "reduce motion" setting so animations can be skipped.

import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

function webPrefersReducedMotion(): boolean {
  if (Platform.OS !== "web" || typeof globalThis.matchMedia !== "function") return false;
  try {
    return Boolean(globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches);
  } catch {
    return false;
  }
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(webPrefersReducedMotion);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(Boolean(enabled));
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (enabled) => {
      setReduced(Boolean(enabled));
    });

    let media: MediaQueryList | null = null;
    const onMedia = (event: MediaQueryListEvent): void => setReduced(event.matches);
    if (Platform.OS === "web" && typeof globalThis.matchMedia === "function") {
      try {
        media = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
        if (media) media.addEventListener("change", onMedia);
      } catch {
        media = null;
      }
    }

    return () => {
      mounted = false;
      subscription.remove();
      if (media) {
        try {
          media.removeEventListener("change", onMedia);
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return reduced;
}
