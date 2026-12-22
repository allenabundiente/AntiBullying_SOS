// Location helpers. Foreground location only (see README: Limitations).

import * as Location from "expo-location";

import type { GeoPoint } from "./types";

const CURRENT_POSITION_TIMEOUT_MS = 12000;

/** Ask for foreground location permission. Returns true when granted. */
export async function ensureForegroundPermission(): Promise<boolean> {
  try {
    // Never let a stalled browser or system prompt freeze the SOS start.
    const current = await withTimeout(Location.getForegroundPermissionsAsync(), 5000);
    if (!current) return false;
    if (current.status === "granted") return true;
    if (!current.canAskAgain) return false;
    const requested = await withTimeout(Location.requestForegroundPermissionsAsync(), 10000);
    return requested?.status === "granted";
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      }
    );
  });
}

function toPoint(position: Location.LocationObject): GeoPoint {
  return {
    lat: position.coords.latitude,
    lng: position.coords.longitude,
    accuracy:
      typeof position.coords.accuracy === "number" && Number.isFinite(position.coords.accuracy)
        ? position.coords.accuracy
        : null,
  };
}

/**
 * Get the current position. Falls back to the last known position when the
 * fresh fix times out (for example indoors). Returns null when nothing works.
 */
export async function getCurrentPoint(timeoutMs: number = CURRENT_POSITION_TIMEOUT_MS): Promise<GeoPoint | null> {
  try {
    const fresh = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      timeoutMs
    );
    if (fresh) return toPoint(fresh);

    const lastKnown = await withTimeout(
      Location.getLastKnownPositionAsync({ maxAge: 120000, requiredAccuracy: 250 }),
      3000
    );
    if (lastKnown) return toPoint(lastKnown);

    // One more try with lower accuracy: faster and often works indoors.
    const balanced = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      8000
    );
    return balanced ? toPoint(balanced) : null;
  } catch {
    return null;
  }
}

/** Best-effort location for the SMS fallback. Returns null quickly when unavailable. */
export async function getQuickPoint(): Promise<GeoPoint | null> {
  try {
    const lastKnown = await withTimeout(Location.getLastKnownPositionAsync({ maxAge: 300000 }), 1500);
    if (lastKnown) return toPoint(lastKnown);
  } catch {
    // ignore and try a fresh fix
  }
  return getCurrentPoint(5000);
}
