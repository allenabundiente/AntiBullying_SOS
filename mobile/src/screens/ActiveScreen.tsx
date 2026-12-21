// Active incident view: status, ID, PIN entry, "Stop & Resolve", and handoff.

import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKeepAwake } from "expo-keep-awake";

import { ApiError, submitIdentity } from "../api";
import { BREADCRUMB_INTERVAL_MS, type ActiveIncident, type ResolveResult } from "../hooks/useSOS";
import { BigButton } from "../components/BigButton";
import { HandoffSection } from "../components/HandoffSection";
import { PinField } from "../components/PinField";
import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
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

  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const colors = theme.colors;

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [idConsent, setIdConsent] = useState(false);
  const [idBusy, setIdBusy] = useState(false);
  const [idAttached, setIdAttached] = useState(false);
  const [idMessage, setIdMessage] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isAlarm = incident.mode === "alarm";
  const isDrill = incident.isDrill;
  const accent = isDrill ? colors.drill : isAlarm ? colors.alarm : colors.silent;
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

  const attachId = async (): Promise<void> => {
    if (idBusy || idAttached || !idConsent || !incident.incidentId || !incident.resolveToken) return;
    const reference = settings.studentId.trim();
    if (!reference) return;
    setIdBusy(true);
    setIdMessage(null);
    try {
      const info = await submitIdentity(incident.incidentId, {
        id_type: "student_id",
        id_reference: reference,
        consent: true,
        resolve_token: incident.resolveToken,
      });
      setIdAttached(true);
      const masked = info.reference_masked ? ` (${info.reference_masked})` : "";
      if (info.status === "verified") {
        setIdMessage(`ID attached and verified${masked}.`);
      } else {
        setIdMessage(`ID attached${masked}. Waiting for responder review.`);
      }
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.status === 409
            ? "An ID is already attached to this SOS."
            : error.message
          : "Could not attach your ID. Try again.";
      setIdMessage(message);
    } finally {
      setIdBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={[styles.statusStrip, { backgroundColor: accent }]}>
        <Text style={styles.statusStripText}>
          {isDrill
            ? isAlarm
              ? "TEST DRILL - LOUD ALARM"
              : "TEST DRILL - SILENT"
            : isAlarm
              ? "LOUD ALARM + SOS ACTIVE"
              : "SILENT SOS ACTIVE"}
        </Text>
        <Text style={styles.statusStripSub}>Elapsed {formatElapsed(now - incident.startedAt)}</Text>
      </View>

      {isDrill ? (
        <View style={[styles.card, styles.drillCard]} accessibilityLiveRegion="polite">
          <Text style={styles.drillTitle}>TEST DRILL - NO RESPONDER ALERT</Text>
          <Text style={styles.drillText}>
            This is a practice run. Telegram and ntfy were not notified. The dashboard shows this
            entry marked as a drill. Enter your PIN below to stop.
          </Text>
        </View>
      ) : null}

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
            {isDrill ? "The drill siren and strong vibration are ON. " : "The siren and strong vibration are ON. "}
            They stop only after you enter the correct PIN below.
          </Text>
        </View>
      ) : (
        <Text style={styles.silentNote}>
          Stay calm. This screen stays quiet. Your location keeps updating in the background of this
          screen every 15 seconds.
        </Text>
      )}

      {incident.incidentId && incident.resolveToken ? (
        <View style={styles.card}>
          <Text style={styles.label}>Optional: add your student ID</Text>
          {settings.studentId.trim() ? (
            <>
              <Text style={styles.note}>
                Only the last 4 characters are stored. A responder checks your ID in person. Never send a
                PhilSys number.
              </Text>
              <Pressable
                onPress={() => setIdConsent(!idConsent)}
                disabled={idAttached || idBusy}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: idConsent, disabled: idAttached || idBusy }}
                accessibilityLabel="I agree that responders may check my student ID"
                style={styles.consentRow}
                hitSlop={8}
              >
                <View style={[styles.checkbox, idConsent ? styles.checkboxOn : null]}>
                  {idConsent ? <Text style={styles.checkmark}>✓</Text> : null}
                </View>
                <Text style={styles.consentText}>I agree that responders may check my student ID.</Text>
              </Pressable>
              <BigButton
                compact
                variant="outline"
                label={idBusy ? "Attaching ID..." : idAttached ? "ID attached" : "Attach ID to this SOS"}
                accessibilityLabel="Attach my student ID to this SOS"
                accessibilityHint="Sends your student ID to responders for review. Only the last 4 characters are stored."
                onPress={() => {
                  void attachId();
                }}
                disabled={!idConsent || idBusy || idAttached}
              />
              {idMessage ? (
                <Text style={styles.idMessage} accessibilityLiveRegion="polite">
                  {idMessage}
                </Text>
              ) : null}
            </>
          ) : (
            <Text style={styles.note}>
              Add your student ID in Settings to attach it during an SOS.
            </Text>
          )}
        </View>
      ) : null}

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
        {busy ? <ActivityIndicator color={colors.muted} style={styles.spinner} /> : null}
      </View>

      <HandoffSection settings={settings} />

      <Text style={styles.footer}>
        Non-Emergency Demo Software. Responders see your updates on the school dashboard while the SOS
        is active.
      </Text>
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    statusStrip: {
      borderRadius: radius.md,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    statusStripText: {
      color: theme.colors.onAccent,
      fontWeight: "900",
      fontSize: theme.font(18),
      letterSpacing: 0.5,
      lineHeight: theme.font(24),
    },
    statusStripSub: {
      color: theme.colors.onAccentMuted,
      fontSize: theme.font(14),
      marginTop: 2,
      fontWeight: "600",
    },
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: spacing.lg,
      marginBottom: spacing.md,
    },
    label: {
      fontSize: theme.font(12),
      fontWeight: "800",
      letterSpacing: 0.6,
      color: theme.colors.faint,
      textTransform: "uppercase",
      marginBottom: spacing.xs,
    },
    incidentId: {
      fontSize: theme.font(30),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: 1,
    },
    note: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      lineHeight: theme.font(20),
      marginTop: spacing.xs,
    },
    divider: {
      height: 1,
      backgroundColor: theme.colors.border,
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
      fontSize: theme.font(15),
      fontWeight: "700",
      color: theme.colors.text,
      flexShrink: 1,
    },
    queueLine: {
      fontSize: theme.font(13),
      color: theme.colors.warningText,
      marginTop: spacing.xs,
      fontWeight: "600",
    },
    offlineCard: {
      backgroundColor: theme.colors.errorBg,
      borderColor: theme.colors.errorBorder,
    },
    offlineTitle: {
      fontWeight: "900",
      color: theme.colors.errorText,
      fontSize: theme.font(16),
      marginBottom: spacing.xs,
    },
    offlineText: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      lineHeight: theme.font(20),
    },
    alarmCard: {
      backgroundColor: theme.colors.errorBg,
      borderColor: theme.colors.errorBorder,
    },
    alarmText: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      fontWeight: "700",
      lineHeight: theme.font(20),
    },
    silentNote: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(19),
      marginBottom: spacing.md,
    },
    error: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      fontWeight: "700",
      marginTop: spacing.sm,
    },
    resolveButton: {
      marginTop: spacing.md,
    },
    drillCard: {
      backgroundColor: theme.colors.drillBg,
      borderColor: theme.colors.drillBorder,
    },
    drillTitle: {
      fontWeight: "900",
      color: theme.colors.drillText,
      fontSize: theme.font(16),
      marginBottom: spacing.xs,
    },
    drillText: {
      color: theme.colors.drillText,
      fontSize: theme.font(14),
      lineHeight: theme.font(20),
    },
    consentRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxOn: {
      backgroundColor: theme.colors.neutral,
      borderColor: theme.colors.neutral,
    },
    checkmark: {
      color: theme.colors.onAccent,
      fontSize: theme.font(15),
      fontWeight: "900",
      lineHeight: theme.font(18),
    },
    consentText: {
      flex: 1,
      fontSize: theme.font(14),
      color: theme.colors.text,
      lineHeight: theme.font(20),
    },
    idMessage: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      fontWeight: "600",
      marginTop: spacing.sm,
      lineHeight: theme.font(18),
    },
    spinner: {
      marginTop: spacing.sm,
    },
    footer: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      textAlign: "center",
      lineHeight: theme.font(17),
      marginTop: spacing.lg,
    },
  });
