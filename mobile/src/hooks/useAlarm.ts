// Loud deterrent alarm: looping siren at max volume plus heavy haptics.
// Uses expo-audio (not the deprecated expo-av).

import { useCallback, useEffect, useRef } from "react";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";

import sirenSource from "../../assets/siren.mp3";

const HAPTIC_PULSE_MS = 800;

export interface AlarmController {
  /** Start the looping siren and the haptic pulse. Safe to call twice. */
  start: () => Promise<void>;
  /** Stop the siren and the haptic pulse, and free the player. Safe to call twice. */
  stop: () => Promise<void>;
}

export function useAlarm(): AlarmController {
  const playerRef = useRef<AudioPlayer | null>(null);
  const pulseRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeRef = useRef(false);

  const stop = useCallback(async () => {
    activeRef.current = false;
    if (pulseRef.current !== null) {
      clearInterval(pulseRef.current);
      pulseRef.current = null;
    }
    const player = playerRef.current;
    playerRef.current = null;
    if (player) {
      try {
        player.pause();
        player.remove();
      } catch {
        // The player was already released; nothing left to stop.
      }
    }
  }, []);

  const start = useCallback(async () => {
    if (activeRef.current) return;
    activeRef.current = true;

    // playsInSilentMode makes the siren audible even with the iOS silent switch on.
    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: "doNotMix",
      });
    } catch (error) {
      console.warn("Could not set audio mode for the siren", error);
    }

    try {
      const player = createAudioPlayer(sirenSource);
      player.loop = true;
      player.volume = 1.0;
      player.play();
      playerRef.current = player;
      if (!activeRef.current) {
        // stop() was called while the player was loading.
        player.pause();
        player.remove();
        playerRef.current = null;
      }
    } catch (error) {
      // Haptics still run even if audio fails, so the alarm is never silent.
      console.warn("Could not start the siren audio", error);
    }

    // Heavy haptics: strong pulse pattern that repeats until stop().
    const pulse = (): void => {
      if (!activeRef.current) return;
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
    };
    pulse();
    if (pulseRef.current !== null) clearInterval(pulseRef.current);
    pulseRef.current = setInterval(pulse, HAPTIC_PULSE_MS);
  }, []);

  useEffect(() => {
    return () => {
      void stop();
    };
  }, [stop]);

  return { start, stop };
}
