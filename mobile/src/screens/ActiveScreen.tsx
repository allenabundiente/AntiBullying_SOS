// Active incident view: status, ID, PIN entry, "Stop & Resolve", and handoff.

import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKeepAwake } from "expo-keep-awake";

import { BREADCRUMB_INTERVAL_MS, type ActiveIncident, type ResolveResult } from "../hooks/useSOS";
import { BigButton } from "../components/BigButton";
import { HandoffSection } from "../components/HandoffSection";
import { PinField } from "../components/PinField";
import { colors, spacing } from "../theme";
import type { UserSettings } from "../types";

interface ActiveScreenProps {
  incident: ActiveIncident;
  settings: UserSettings;
  onResolve: (pin: string) => Promise<ResolveResult>;
}

/** "0:42" or "1:02:07" */
function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number): string => (n < 10 ? `0${n}` : `${n}`);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function ActiveScreen({ incident, settings, onResolve }: ActiveScreenProps) {
  // Keep the screen on while an SOS is active so breadcrumbs keep flowing.
  useKeepAwake("sos-active");

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isAlarm = incident.mode === "alarm";
  const accent = isAlarm ? colors.alarm : colors.silent;
  const pending = incident.incidentId === null;

  const sinceSentMs = incident.lastSentAt !== null ? Math.max(0, now - incident.lastSentAt) : null;
  const nextInSeconds =
    sinceSentMs !== null ? Math.max(0, Math.ceil((BREADCRUMB_INTERVAL_MS - sinceSentMs) / 1000)) : null;

  const submitPin = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onResolve(pin);
      if (!result.ok) {
        // Generic message only. Never show hints about the correct PIN.
        setError(result.message ?? "Incorrect PIN. Try again.");
        setPin("");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.statusStrip, { backgroundColor: accent }]}>
        <Text style={styles.statusStripText}>
          {isAlarm ? "LOUD ALARM + SOS ACTIVE" : "SILENT SOS ACTIVE"}
        </Text>
        <Text style={styles.statusStripSub}>Elapsed {formatElapsed(now - incident.startedAt)}</Text>
      </View>

      {incident.offline ? (
        <View style={[styles.card, styles.offlineCard]} accessibilityLiveRegion="assertive">
          <Text style={styles.offlineTitle}>Offline - use Call/SMS fallback</Text>
          <Text style={styles.offlineText}>
            The server cannot be reached. Location points are kept on this phone and sent when the
            connection returns. Use the call and SMS buttons below now if you need help.
          </Text>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.label}>Incident ID</Text>
        <Text style={styles.incidentId} selectable>
          {incident.incidentId ? `#${incident.incidentId}` : "PENDING"}
        </Text>
        {pending ? (
          <Text style={styles.note}>
            Waiting for the server to receive this SOS. Points are saved on this phone and will be sent
            when the connection returns.
          </Text>
        ) : (
          <Text style={styles.note} numberOfLines={4}>
            {incident.address ?? "Address appears after the server receives the SOS."}
          </Text>
        )}

        <View style={styles.divider} />

        {pending ? (
          <Text style={styles.sentLine}>Not sent yet. Retrying every 15 seconds.</Text>
        ) : incident.lastSentAt !== null ? (
          <View style={styles.sentRow}>
            <View style={[styles.sentDot, { backgroundColor: incident.offline ? colors.faint : colors.success }]} />
            <Text style={styles.sentLine}>
              {incident.offline
                ? `Last sent ${formatElapsed(sinceSentMs ?? 0)} ago`
                : isAlarm
                  ? `Location sent ${formatElapsed(sinceSentMs ?? 0)} ago`
                  : `Sent ${formatElapsed(sinceSentMs ?? 0)} ago`}
              {!incident.offline && nextInSeconds !== null ? ` - next update in ${nextInSeconds}s` : ""}
            </Text>
          </View>
        ) : (
          <Text style={styles.sentLine}>Sending your first location...</Text>
        )}

        {incident.queuedCount > 0 ? (
          <Text style={styles.queueLine}>
            {incident.queuedCount} location {incident.queuedCount === 1 ? "point" : "points"} waiting in
            memory
          </Text>
        ) : null}
      </View>

      {isAlarm ? (
        <View style={[styles.card, styles.alarmCard]}>
          <Text style={styles.alarmText}>
            The siren and strong vibration are ON. They stop only after you enter the correct PIN below.
          </Text>
        </View>
      ) : (
        <Text style={styles.silentNote}>
          Stay calm. This screen stays quiet. Your location keeps updating in the background of this
          screen every 15 seconds.
        </Text>
      )}

      <View style={styles.card}>
        <Text style={styles.label}>Enter your PIN to stop</Text>
        <PinField
          value={pin}
          onChangeText={(text) => {
            setPin(text);
            if (error) setError(null);
          }}
          placeholder="PIN"
          accessibilityLabel="Enter your PIN to stop the SOS"
          editable={!busy}
          onSubmitEditing={() => {
            void submitPin();
          }}
        />
        {error ? (
          <Text style={styles.error} accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        <BigButton
          label={busy ? "Checking PIN..." : "Stop & Resolve"}
          accessibilityLabel="Stop and resolve SOS"
          accessibilityHint="Verifies your PIN, stops location updates, and turns off the siren"
          onPress={() => {
            void submitPin();
          }}
          disabled={busy || pin.length === 0}
          style={styles.resolveButton}
        />
        {busy ? <ActivityIndicator color={colors.neutral} style={styles.spinner} /> : null}
      </View>

      <HandoffSection settings={settings} />

      <Text style={styles.footer}>
        Non-Emergency Demo Software. Responders see your updates on the school dashboard while the SOS
        is active.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  statusStrip: {
    borderRadius: 14,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  statusStripText: {
    color: colors.white,
    fontWeight: "900",
    fontSize: 18,
    letterSpacing: 0.5,
  },
  statusStripSub: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 14,
    marginTop: 2,
    fontWeight: "600",
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: colors.faint,
    textTransform: "uppercase",
    marginBottom: spacing.xs,
  },
  incidentId: {
    fontSize: 30,
    fontWeight: "900",
    color: colors.text,
    letterSpacing: 1,
  },
  note: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  sentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  sentDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sentLine: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text,
    flexShrink: 1,
  },
  queueLine: {
    fontSize: 13,
    color: colors.warningText,
    marginTop: spacing.xs,
    fontWeight: "600",
  },
  offlineCard: {
    backgroundColor: colors.errorBg,
    borderColor: "#fca5a5",
  },
  offlineTitle: {
    fontWeight: "900",
    color: colors.errorText,
    fontSize: 16,
    marginBottom: spacing.xs,
  },
  offlineText: {
    color: colors.errorText,
    fontSize: 14,
    lineHeight: 20,
  },
  alarmCard: {
    backgroundColor: colors.errorBg,
    borderColor: "#fca5a5",
  },
  alarmText: {
    color: colors.errorText,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20,
  },
  silentNote: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 19,
    marginBottom: spacing.md,
  },
  error: {
    color: colors.errorText,
    fontSize: 14,
    fontWeight: "700",
    marginTop: spacing.sm,
  },
  resolveButton: {
    marginTop: spacing.md,
  },
  spinner: {
    marginTop: spacing.sm,
  },
  footer: {
    fontSize: 12,
    color: colors.faint,
    textAlign: "center",
    lineHeight: 17,
    marginTop: spacing.lg,
  },
});
