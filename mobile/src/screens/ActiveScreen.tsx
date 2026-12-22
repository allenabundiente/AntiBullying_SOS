// Active incident view: discreet status, responder acknowledgement, Cancel
// with confirmation, and Call buttons that stay visible outside the menu.

import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useKeepAwake } from "expo-keep-awake";

import { ApiError, getIncidentStatus, submitIdentity } from "../api";
import { BREADCRUMB_INTERVAL_MS, type ActiveIncident, type ResolveResult } from "../hooks/useSOS";
import { BigButton } from "../components/BigButton";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { GlassCard, Screen } from "../components/Glass";
import { HandoffSection } from "../components/HandoffSection";
import { PinField } from "../components/PinField";
import { useReducedMotion } from "../hooks/useReducedMotion";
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

/** "12s ago", "3m ago", "2h ago" */
function formatAgo(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  return `${h}h ago`;
}

function formatClock(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString();
}

export function ActiveScreen({ incident, settings, onResolve }: ActiveScreenProps) {
  // Keep the screen on while an SOS is active so breadcrumbs keep flowing.
  useKeepAwake("sos-active");

  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const colors = theme.colors;

  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [idConsent, setIdConsent] = useState(false);
  const [idBusy, setIdBusy] = useState(false);
  const [idAttached, setIdAttached] = useState(false);
  const [idMessage, setIdMessage] = useState<string | null>(null);
  const [ackAt, setAckAt] = useState<string | null>(null);
  const [ackBy, setAckBy] = useState<string | null>(null);
  const [pointsSent, setPointsSent] = useState<number | null>(null);
  const [statusOffline, setStatusOffline] = useState(false);
  const [serverEnded, setServerEnded] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const incidentId = incident.incidentId;
  const resolveToken = incident.resolveToken;

  const pollStatus = useCallback(async (): Promise<void> => {
    if (!incidentId || !resolveToken) return;
    try {
      const status = await getIncidentStatus(incidentId, resolveToken);
      setStatusOffline(false);
      setAckAt(status.acknowledged_at);
      setAckBy(status.acknowledged_by);
      setPointsSent(status.points_recorded);
      if (status.status === "RESOLVED") setServerEnded(true);
    } catch (caught) {
      if (caught instanceof ApiError) {
        if (caught.isNetworkError) {
          setStatusOffline(true);
        } else if (caught.status === 403 || caught.status === 404 || caught.status === 409) {
          // The resolve token is cleared when the incident ends.
          setServerEnded(true);
        }
      }
    }
  }, [incidentId, resolveToken]);

  useEffect(() => {
    if (!incidentId || !resolveToken) return;
    const kickoff = setTimeout(() => {
      void pollStatus();
    }, 0);
    const timer = setInterval(() => {
      void pollStatus();
    }, 10000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [incidentId, pollStatus, resolveToken]);

  const isAlarm = incident.mode === "alarm";
  const isDrill = incident.isDrill;
  const pending = incident.incidentId === null;

  const sinceSentMs = incident.lastSentAt !== null ? Math.max(0, now - incident.lastSentAt) : null;
  const nextInSeconds =
    sinceSentMs !== null ? Math.max(0, Math.ceil((BREADCRUMB_INTERVAL_MS - sinceSentMs) / 1000)) : null;
  const lastLocationText = incident.offline
    ? "Connection lost"
    : incident.lastSentAt !== null
      ? formatAgo(sinceSentMs ?? 0)
      : pending
        ? "Not sent yet"
        : "Sending...";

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

  const openCancel = (): void => {
    if (busy) return;
    if (pin.trim().length === 0) {
      setError("Enter your PIN, then tap Cancel SOS.");
      return;
    }
    setError(null);
    setConfirmOpen(true);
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
    } catch (caught) {
      const message =
        caught instanceof ApiError
          ? caught.status === 409
            ? "An ID is already attached to this SOS."
            : caught.message
          : "Could not attach your ID. Try again.";
      setIdMessage(message);
    } finally {
      setIdBusy(false);
    }
  };

  const callEmergency = (): void => {
    void Linking.openURL("tel:911").catch(() => undefined);
  };

  const connectionLost = incident.offline || statusOffline;

  return (
    <View style={styles.root}>
      <Screen scroll={false} contentStyle={styles.screenContent}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {isAlarm ? (
            <View style={[styles.alarmStrip, { backgroundColor: colors.alarm }]}>
              <Text style={styles.alarmStripText}>
                {isDrill ? "TEST DRILL - LOUD ALARM" : "LOUD ALARM + SOS ACTIVE"}
              </Text>
              <Text style={styles.alarmStripSub}>Elapsed {formatElapsed(now - incident.startedAt)}</Text>
            </View>
          ) : (
            <GlassCard strong padded={false} style={styles.discreetStrip}>
              <View style={styles.discreetRow}>
                <View style={[styles.discreetDot, { backgroundColor: colors.silent }]} />
                <View style={styles.discreetTextWrap}>
                  <Text style={styles.discreetTitle}>
                    {isDrill ? "Test drill - Silent SOS" : "Silent SOS active"}
                  </Text>
                  <Text style={styles.discreetSub}>
                    Stay calm. This screen keeps quiet. Elapsed {formatElapsed(now - incident.startedAt)}
                  </Text>
                </View>
              </View>
            </GlassCard>
          )}

          {isDrill ? (
            <GlassCard strong style={styles.drillCard}>
              <Text style={styles.drillTitle}>TEST DRILL - NO RESPONDER ALERT</Text>
              <Text style={styles.drillText}>
                Practice run. Telegram and ntfy were not notified. Enter your PIN below to stop.
              </Text>
            </GlassCard>
          ) : null}

          {connectionLost ? (
            <GlassCard strong style={styles.offlineCard} accessibilityLabel="Connection lost">
              <Text style={styles.offlineTitle}>Connection lost</Text>
              <Text style={styles.offlineText}>
                The server cannot be reached. Location points are kept on this phone and sent when the
                connection returns. Use Call 911 or SMS now if you need help.
              </Text>
            </GlassCard>
          ) : null}

          {serverEnded ? (
            <GlassCard strong style={styles.endedCard}>
              <Text style={styles.endedTitle}>This SOS was closed by a responder.</Text>
              <Text style={styles.endedText}>Tracking will stop now. Tap Cancel SOS to clear this screen.</Text>
            </GlassCard>
          ) : null}

          <GlassCard strong style={styles.card}>
            <Text style={styles.label}>Incident</Text>
            <Text style={styles.incidentId} selectable>
              {incident.incidentId ? `#${incident.incidentId}` : "PENDING"}
            </Text>
            {pending ? (
              <Text style={styles.note}>
                Waiting for the server to receive this SOS. Points are saved on this phone and sent when
                the connection returns.
              </Text>
            ) : (
              <Text style={styles.note}>{incident.address ?? "Address appears after the server receives the SOS."}</Text>
            )}

            <View style={styles.divider} />

            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Last location sent</Text>
              <Text style={styles.statValue}>
                {lastLocationText}
                {!incident.offline && incident.lastSentAt !== null && nextInSeconds !== null
                  ? ` • next in ${nextInSeconds}s`
                  : ""}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Points sent</Text>
              <Text style={styles.statValue}>
                {pointsSent !== null ? pointsSent : incident.lastSentAt !== null ? "1+" : "0"}
                {incident.queuedCount > 0 ? ` (${incident.queuedCount} queued)` : ""}
              </Text>
            </View>
            {pending ? (
              <Text style={styles.note}>Not sent yet. Retrying every 15 seconds.</Text>
            ) : null}
          </GlassCard>

          <GlassCard strong style={styles.card}>
            <Text style={styles.label}>Responder acknowledged</Text>
            {ackAt ? (
              <Text style={styles.ackYes}>
                Yes{ackBy ? ` by ${ackBy}` : ""} at {formatClock(ackAt)}.
              </Text>
            ) : (
              <Text style={styles.ackNo}>
                {pending || connectionLost
                  ? "Waiting for connection."
                  : "Not yet. A responder will acknowledge when they see your SOS."}
              </Text>
            )}
          </GlassCard>

          {isAlarm ? (
            <GlassCard strong style={styles.alarmCard}>
              <Text style={styles.alarmText}>
                {isDrill ? "The drill siren and strong vibration are ON. " : "The siren and strong vibration are ON. "}
                They stop only after you enter the correct PIN.
              </Text>
            </GlassCard>
          ) : null}

          {incident.incidentId && incident.resolveToken ? (
            <GlassCard strong style={styles.card}>
              <Text style={styles.label}>Optional: add your student ID</Text>
              {settings.studentId.trim() ? (
                <>
                  <Text style={styles.note}>
                    Only the last 4 characters are stored. A responder checks your ID in person. Never
                    send a PhilSys number.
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
                <Text style={styles.note}>Add your student ID in Settings to attach it during an SOS.</Text>
              )}
            </GlassCard>
          ) : null}

          <GlassCard strong style={styles.card}>
            <Text style={styles.label}>Enter your PIN to cancel</Text>
            <PinField
              value={pin}
              onChangeText={(text) => {
                setPin(text);
                if (error) setError(null);
              }}
              placeholder="PIN"
              accessibilityLabel="Enter your PIN to cancel the SOS"
              editable={!busy}
              onSubmitEditing={openCancel}
            />
            {error ? (
              <Text style={styles.error} accessibilityLiveRegion="assertive">
                {error}
              </Text>
            ) : null}
            <BigButton
              label={busy ? "Checking PIN..." : "Cancel SOS"}
              accessibilityLabel="Cancel and stop this SOS"
              accessibilityHint="Asks for confirmation, then checks your PIN and stops tracking and the siren"
              onPress={openCancel}
              disabled={busy || pin.length === 0}
              style={styles.resolveButton}
            />
            {busy ? <ActivityIndicator color={colors.muted} style={styles.spinner} /> : null}
          </GlassCard>

          <HandoffSection settings={settings} />

          <Text style={styles.footer}>
            Non-Emergency Demo Software. Responders see your updates on the school dashboard while the
            SOS is active.
          </Text>
        </ScrollView>
      </Screen>

      <View style={styles.dockWrap} pointerEvents="box-none">
        <GlassCard strong style={styles.dock}>
          <BigButton
            compact
            variant="outline"
            label="Call 911"
            accessibilityLabel="Call 911 national emergency hotline"
            onPress={callEmergency}
            style={styles.dockButton}
          />
          <BigButton
            compact
            variant="alarm"
            label="Cancel SOS"
            accessibilityLabel="Cancel and stop this SOS"
            onPress={openCancel}
            disabled={busy}
            style={styles.dockButton}
          />
        </GlassCard>
      </View>

      <ConfirmDialog
        visible={confirmOpen}
        reducedMotion={reducedMotion}
        title="Cancel this SOS?"
        message={
          isDrill
            ? "This stops the test drill, your location updates, and the siren."
            : "This stops your location updates and the siren. Responders will see the SOS as resolved."
        }
        confirmLabel="Stop SOS"
        cancelLabel="Keep SOS"
        destructive
        busy={busy}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void submitPin();
        }}
      />
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    screenContent: {
      paddingHorizontal: 0,
      paddingTop: 0,
      paddingBottom: 0,
    },
    content: {
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: 150,
    },
    alarmStrip: {
      borderRadius: radius.lg,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    alarmStripText: {
      color: theme.colors.onAccent,
      fontWeight: "900",
      fontSize: theme.font(18),
      letterSpacing: 0.5,
      lineHeight: theme.font(24),
    },
    alarmStripSub: {
      color: theme.colors.onAccentMuted,
      fontSize: theme.font(14),
      marginTop: 2,
      fontWeight: "600",
    },
    discreetStrip: {
      marginBottom: spacing.md,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.lg,
    },
    discreetRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    discreetDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      opacity: 0.85,
    },
    discreetTextWrap: {
      flex: 1,
    },
    discreetTitle: {
      fontSize: theme.font(15),
      fontWeight: "700",
      color: theme.colors.text,
    },
    discreetSub: {
      fontSize: theme.font(12),
      color: theme.colors.muted,
      marginTop: 2,
      lineHeight: theme.font(17),
    },
    card: {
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
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors.hairline,
      marginVertical: spacing.md,
    },
    statRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    statLabel: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      fontWeight: "600",
    },
    statValue: {
      fontSize: theme.font(14),
      color: theme.colors.text,
      fontWeight: "800",
      flexShrink: 1,
    },
    ackYes: {
      fontSize: theme.font(15),
      fontWeight: "800",
      color: theme.colors.success,
      lineHeight: theme.font(21),
    },
    ackNo: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      lineHeight: theme.font(20),
    },
    offlineCard: {
      marginBottom: spacing.md,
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
    endedCard: {
      marginBottom: spacing.md,
      borderColor: theme.colors.warningBorder,
    },
    endedTitle: {
      fontWeight: "900",
      color: theme.colors.warningText,
      fontSize: theme.font(15),
    },
    endedText: {
      color: theme.colors.warningText,
      fontSize: theme.font(13),
      lineHeight: theme.font(18),
      marginTop: spacing.xs,
    },
    alarmCard: {
      marginBottom: spacing.md,
      borderColor: theme.colors.errorBorder,
    },
    alarmText: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      fontWeight: "700",
      lineHeight: theme.font(20),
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
      marginBottom: spacing.md,
      borderColor: theme.colors.drillBorder,
    },
    drillTitle: {
      fontWeight: "900",
      color: theme.colors.drillText,
      fontSize: theme.font(15),
      marginBottom: spacing.xs,
    },
    drillText: {
      color: theme.colors.drillText,
      fontSize: theme.font(13),
      lineHeight: theme.font(19),
    },
    consentRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginBottom: spacing.md,
      minHeight: 44,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: theme.colors.muted,
      backgroundColor: theme.colors.inputBg,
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
    dockWrap: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
      paddingTop: spacing.sm,
    },
    dock: {
      width: "100%",
      maxWidth: 720,
      flexDirection: "row",
      gap: spacing.sm,
      padding: spacing.sm,
      borderRadius: radius.xl,
    },
    dockButton: {
      flex: 1,
    },
  });
