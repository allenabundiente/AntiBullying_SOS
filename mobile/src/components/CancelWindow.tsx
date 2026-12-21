// Short countdown before an SOS starts, so a wrong tap can be cancelled
// before the siren or the responder alert begins.

import { StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "../theme";
import type { SosMode } from "../types";
import { BigButton } from "./BigButton";

interface CancelWindowProps {
  mode: SosMode;
  isDrill: boolean;
  secondsLeft: number;
  onCancel: () => void;
}

export function CancelWindow({ mode, isDrill, secondsLeft, onCancel }: CancelWindowProps) {
  const name = mode === "alarm" ? "Loud Alarm + SOS" : "Silent SOS";
  const title = isDrill ? `Test drill: ${name}` : name;
  return (
    <View style={styles.wrap} accessibilityLiveRegion="assertive">
      <Text style={styles.eyebrow}>{isDrill ? "TEST DRILL" : "STARTING SOON"}</Text>
      <Text style={styles.count}>{secondsLeft}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.timerText}>
        Starting in {secondsLeft} {secondsLeft === 1 ? "second" : "seconds"}...
      </Text>
      <Text style={styles.help}>
        {mode === "alarm" && !isDrill
          ? "The loud siren starts when the countdown reaches zero. "
          : ""}
        Tap Cancel now if you pressed the wrong button.
      </Text>
      {isDrill ? (
        <Text style={styles.drillNote}>
          Practice run. No Telegram or ntfy alert will be sent to responders.
        </Text>
      ) : null}
      <BigButton
        label="Cancel"
        accessibilityLabel="Cancel and do not start the SOS"
        accessibilityHint="Stops the countdown and returns to the home screen"
        variant="outline"
        onPress={onCancel}
        style={styles.cancel}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  eyebrow: {
    fontSize: 14,
    fontWeight: "900",
    letterSpacing: 1.2,
    color: colors.drill,
  },
  count: {
    fontSize: 84,
    fontWeight: "900",
    color: colors.text,
    marginTop: spacing.sm,
  },
  title: {
    fontSize: 24,
    fontWeight: "900",
    color: colors.text,
    textAlign: "center",
  },
  timerText: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.muted,
    marginTop: spacing.sm,
  },
  help: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
    lineHeight: 20,
    marginTop: spacing.md,
  },
  drillNote: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.drillText,
    backgroundColor: colors.drillBg,
    borderRadius: 10,
    padding: spacing.md,
    textAlign: "center",
    marginTop: spacing.md,
    lineHeight: 20,
    overflow: "hidden",
  },
  cancel: {
    marginTop: spacing.xl,
    alignSelf: "stretch",
  },
});
