// Core SOS state machine: starts an incident, streams breadcrumbs every
// 15 seconds, retries while offline, and resolves the incident with the PIN.

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, resolveSos, sendLocation, startSos } from "../api";
import { ensureForegroundPermission, getCurrentPoint } from "../location";
import type { GeoPoint, SosMode, UserSettings } from "../types";
import { useAlarm } from "./useAlarm";

/** Breadcrumb interval required by the prototype spec. */
export const BREADCRUMB_INTERVAL_MS = 15000;
/** Keep at most one hour of queued points in memory (240 x 15 s). */
const MAX_QUEUED_POINTS = 240;

export type SosPhase = "idle" | "starting" | "active";

export interface ActiveIncident {
  /** null while the server has not accepted the SOS yet (offline start). */
  incidentId: string | null;
  /** One-time secret from the server. Needed to resolve or attach an ID. */
  resolveToken: string | null;
  mode: SosMode;
  /** True for a practice run: the server sends no Telegram/ntfy alerts. */
  isDrill: boolean;
  startedAt: number;
  address: string | null;
  mapsLink: string | null;
  /** True when the last server call failed because of the network. */
  offline: boolean;
  /** Local time of the last successfully sent breadcrumb. */
  lastSentAt: number | null;
  /** Number of breadcrumbs waiting in memory. */
  queuedCount: number;
}

export interface StartResult {
  ok: boolean;
  message?: string;
}

export interface ResolveResult {
  ok: boolean;
  message?: string;
}

export interface SosController {
  phase: SosPhase;
  incident: ActiveIncident | null;
  /** Last error or info message for the home screen. */
  notice: string | null;
  start: (mode: SosMode, isDrill?: boolean) => Promise<StartResult>;
  resolve: (pin: string) => Promise<ResolveResult>;
  dismissNotice: () => void;
  /** Stop tracking and the alarm at once (used on log out). */
  stopTrackingNow: () => void;
}

interface QueuedPoint extends GeoPoint {
  recordedAt: number;
}

type FlushResult = "ok" | "network" | "ended";

export function useSOS(settings: UserSettings | null): SosController {
  const [phase, setPhase] = useState<SosPhase>("idle");
  const [incident, setIncident] = useState<ActiveIncident | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const alarm = useAlarm();
  const settingsRef = useRef<UserSettings | null>(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const phaseRef = useRef<SosPhase>("idle");
  const incidentRef = useRef<ActiveIncident | null>(null);
  const queueRef = useRef<QueuedPoint[]>([]);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickBusyRef = useRef(false);
  const mountedRef = useRef(true);

  const applyIncident = useCallback((next: ActiveIncident | null): void => {
    incidentRef.current = next;
    if (mountedRef.current) setIncident(next);
  }, []);

  const patchIncident = useCallback(
    (patch: Partial<ActiveIncident>): void => {
      const current = incidentRef.current;
      if (!current) return;
      applyIncident({ ...current, ...patch });
    },
    [applyIncident]
  );

  const setPhaseSafe = useCallback((next: SosPhase): void => {
    phaseRef.current = next;
    if (mountedRef.current) setPhase(next);
  }, []);

  const stopTracking = useCallback((): void => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    queueRef.current = [];
    tickBusyRef.current = false;
  }, []);

  /** Stop breadcrumbs and the alarm, then return to the home screen. */
  const stopAll = useCallback((): void => {
    stopTracking();
    void alarm.stop();
    applyIncident(null);
    setPhaseSafe("idle");
  }, [alarm, applyIncident, setPhaseSafe, stopTracking]);

  const pushQueue = useCallback((entry: QueuedPoint): void => {
    const next = [...queueRef.current, entry];
    queueRef.current = next.length > MAX_QUEUED_POINTS ? next.slice(next.length - MAX_QUEUED_POINTS) : next;
  }, []);

  /** Send one breadcrumb. Never throws. */
  const sendOne = useCallback(async (incidentId: string, point: GeoPoint): Promise<"sent" | FlushResult> => {
    try {
      await sendLocation(incidentId, point);
      return "sent";
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.isNetworkError) return "network";
        if (error.status === 404 || error.status === 409) return "ended";
      }
      return "network";
    }
  }, []);

  /** Send all queued breadcrumbs in order. Stops at the first network error. */
  const flushQueue = useCallback(
    async (incidentId: string): Promise<FlushResult> => {
      const pending = queueRef.current;
      if (pending.length === 0) return "ok";
      queueRef.current = [];
      const remaining: QueuedPoint[] = [];
      let result: FlushResult = "ok";
      let lastSentAt: number | null = null;

      for (let i = 0; i < pending.length; i += 1) {
        const entry = pending[i];
        const sent = await sendOne(incidentId, entry);
        if (sent === "sent") {
          lastSentAt = Date.now();
          continue;
        }
        if (sent === "ended") {
          result = "ended";
          remaining.push(...pending.slice(i));
          break;
        }
        // Network error: keep this point and the rest for the next retry.
        result = "network";
        remaining.push(...pending.slice(i));
        break;
      }

      queueRef.current = remaining;
      patchIncident({
        queuedCount: remaining.length,
        offline: result === "network",
        ...(lastSentAt !== null ? { lastSentAt } : {}),
      });
      return result;
    },
    [patchIncident, sendOne]
  );

  const handleRemoteEnd = useCallback((): void => {
    stopAll();
    setNotice("This SOS was already ended on the server. Tracking stopped.");
  }, [setNotice, stopAll]);

  /** Called after the local SOS state is active; retries the initial upload. */
  const attemptStart = useCallback(
    async (entry: QueuedPoint): Promise<void> => {
      const current = incidentRef.current;
      const currentSettings = settingsRef.current;
      if (!current || !currentSettings) return;
      try {
        const response = await startSos({
          user_label: currentSettings.label,
          mode: current.mode,
          lat: entry.lat,
          lng: entry.lng,
          pin: currentSettings.pin,
          is_drill: current.isDrill,
        });
        if (phaseRef.current !== "active") return;
        patchIncident({
          incidentId: response.incident_id,
          resolveToken: response.resolve_token || null,
          address: response.address,
          mapsLink: response.maps_link,
          offline: false,
          lastSentAt: Date.now(),
        });
        if (mountedRef.current) setNotice(null);
        const flushed = await flushQueue(response.incident_id);
        if (flushed === "ended") handleRemoteEnd();
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          // The server rejected the request itself (for example a bad PIN).
          // Retrying will not help, so stop and explain.
          stopAll();
          setNotice("The server rejected the SOS. Check your PIN in Settings, or use Call/SMS below.");
          return;
        }
        pushQueue(entry);
        patchIncident({
          offline: error instanceof ApiError ? error.isNetworkError : false,
          queuedCount: queueRef.current.length,
        });
        if (error instanceof ApiError && !error.isNetworkError && mountedRef.current) {
          setNotice(error.message);
        }
      }
    },
    [flushQueue, handleRemoteEnd, patchIncident, pushQueue, setNotice, stopAll]
  );

  /** Runs every 15 seconds: get a new position and send it. */
  const tick = useCallback(async (): Promise<void> => {
    if (tickBusyRef.current || phaseRef.current !== "active") return;
    const current = incidentRef.current;
    if (!current) return;
    tickBusyRef.current = true;
    try {
      const point = await getCurrentPoint(10000);
      if (!point || phaseRef.current !== "active") return;
      const entry: QueuedPoint = { ...point, recordedAt: Date.now() };

      if (current.incidentId === null) {
        // Offline start: keep trying to create the incident on the server.
        await attemptStart(entry);
        return;
      }

      if (queueRef.current.length > 0) {
        // Flush older points first, then this new one.
        pushQueue(entry);
        const flushed = await flushQueue(current.incidentId);
        if (flushed === "ended") handleRemoteEnd();
        return;
      }

      const sent = await sendOne(current.incidentId, entry);
      if (sent === "sent") {
        patchIncident({ lastSentAt: Date.now(), offline: false, queuedCount: 0 });
        if (mountedRef.current) setNotice(null);
      } else if (sent === "ended") {
        handleRemoteEnd();
      } else {
        pushQueue(entry);
        patchIncident({ offline: true, queuedCount: queueRef.current.length });
      }
    } finally {
      tickBusyRef.current = false;
    }
  }, [attemptStart, flushQueue, handleRemoteEnd, patchIncident, pushQueue, sendOne, setNotice]);

  const start = useCallback(
    async (mode: SosMode, isDrill = false): Promise<StartResult> => {
      if (phaseRef.current !== "idle") {
        return { ok: false, message: "An SOS is already active." };
      }
      const currentSettings = settingsRef.current;
      if (!currentSettings) {
        return { ok: false, message: "Finish setup first." };
      }

      setPhaseSafe("starting");
      if (mountedRef.current) setNotice(null);

      const granted = await ensureForegroundPermission();
      if (!granted) {
        setPhaseSafe("idle");
        const message = "Location permission is needed for SOS. You can still use Call/SMS below.";
        if (mountedRef.current) setNotice(message);
        return { ok: false, message };
      }

      const firstPoint = await getCurrentPoint();
      if (!firstPoint) {
        setPhaseSafe("idle");
        const message = "Could not get your location. Move to an open area and try again, or use Call/SMS below.";
        if (mountedRef.current) setNotice(message);
        return { ok: false, message };
      }

      // The alarm is local: start it at once, even if the network is down.
      if (mode === "alarm") {
        void alarm.start();
      }

      queueRef.current = [];
      applyIncident({
        incidentId: null,
        resolveToken: null,
        mode,
        isDrill,
        startedAt: Date.now(),
        address: null,
        mapsLink: null,
        offline: false,
        lastSentAt: null,
        queuedCount: 0,
      });
      setPhaseSafe("active");

      await attemptStart({ ...firstPoint, recordedAt: Date.now() });

      if (intervalRef.current !== null) clearInterval(intervalRef.current);
      intervalRef.current = setInterval(() => {
        void tick();
      }, BREADCRUMB_INTERVAL_MS);

      return { ok: true };
    },
    [alarm, applyIncident, attemptStart, setPhaseSafe, tick]
  );

  const resolve = useCallback(
    async (pin: string): Promise<ResolveResult> => {
      if (phaseRef.current !== "active") {
        return { ok: false, message: "No active SOS." };
      }
      const current = incidentRef.current;
      const currentSettings = settingsRef.current;
      if (!current || !currentSettings) {
        return { ok: false, message: "No active SOS." };
      }

      const cleaned = pin.trim();
      if (!/^\d{1,8}$/.test(cleaned) || cleaned.length === 0) {
        return { ok: false, message: "Incorrect PIN. Try again." };
      }

      if (current.incidentId === null) {
        // The server never received this SOS. Check the PIN stored on this device.
        if (cleaned !== currentSettings.pin) {
          return { ok: false, message: "Incorrect PIN. Try again." };
        }
        stopAll();
        return { ok: true };
      }

      if (!current.resolveToken) {
        return {
          ok: false,
          message: "Cannot stop the SOS. Check your connection, or call for help below.",
        };
      }

      try {
        await resolveSos(current.incidentId, cleaned, current.resolveToken);
        stopAll();
        return { ok: true };
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.status === 403) {
            return { ok: false, message: "Incorrect PIN. Try again." };
          }
          if (error.status === 423) {
            return {
              ok: false,
              message:
                error.retryAfterSeconds !== null
                  ? `Too many attempts. Try again in ${error.retryAfterSeconds} seconds.`
                  : "Too many attempts. Wait a minute and try again.",
            };
          }
          if (error.status === 409 || error.status === 404) {
            stopAll();
            const message = "This SOS is no longer active on the server. Tracking stopped.";
            if (mountedRef.current) setNotice(message);
            return { ok: true, message };
          }
          if (error.isNetworkError) {
            return {
              ok: false,
              message: "Cannot reach the server. Check your connection, or call for help below.",
            };
          }
        }
        return { ok: false, message: "Could not stop the SOS. Try again." };
      }
    },
    [setNotice, stopAll]
  );

  const dismissNotice = useCallback((): void => {
    setNotice(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopTracking();
      void alarm.stop();
    };
  }, [alarm, stopTracking]);

  const stopTrackingNow = useCallback((): void => {
    stopAll();
    setNotice(null);
  }, [setNotice, stopAll]);

  return { phase, incident, notice, start, resolve, dismissNotice, stopTrackingNow };
}
