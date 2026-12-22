// Short countdown before an SOS starts, so a wrong press can be cancelled
// before the siren or the responder alert begins.

import { StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { SosMode } from "../types";
import { BigButton } from "./BigButton";
import { GlassCard, Screen } from "./Glass";

interface CancelWindowProps {
  mode: SosMode;
  isDrill: boolean;
  secondsLeft: number;
  onCancel: () => void;
}

export function CancelWindow({ mode, isDrill, secondsLeft, onCancel }: CancelWindowProps) {
  const styles = useThemedStyles(createStyles);
  const name = mode === "alarm" ? "Loud Alarm + SOS" : "Silent SOS";
  const title = isDrill ? `Test drill: ${name}` : name;
  return (
    <Screen scroll={false} contentStyle={styles.screen}>
      <View style={styles.wrap} accessibilityLiveRegion="assertive">
        <GlassCard strong style={styles.card}>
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
        </GlassCard>
      </View>
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    screen: {
      justifyContent: "center",
      paddingBottom: spacing.xxl,
    },
    wrap: {
      alignItems: "center",
      justifyContent: "center",
    },
    card: {
      width: "100%",
      alignItems: "center",
      padding: spacing.xl,
    },
    eyebrow: {
      fontSize: theme.font(14),
      fontWeight: "900",
      letterSpacing: 1.2,
      color: theme.colors.drill,
    },
    count: {
      fontSize: theme.font(84),
      fontWeight: "900",
      color: theme.colors.text,
      marginTop: spacing.sm,
    },
    title: {
      fontSize: theme.font(24),
      fontWeight: "900",
      color: theme.colors.text,
      textAlign: "center",
    },
    timerText: {
      fontSize: theme.font(16),
      fontWeight: "700",
      color: theme.colors.muted,
      marginTop: spacing.sm,
    },
    help: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      textAlign: "center",
      lineHeight: theme.font(20),
      marginTop: spacing.md,
    },
    drillNote: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.drillText,
      backgroundColor: theme.colors.drillBg,
      borderWidth: 1,
      borderColor: theme.colors.drillBorder,
      borderRadius: radius.sm,
      padding: spacing.md,
      textAlign: "center",
      marginTop: spacing.md,
      lineHeight: theme.font(20),
      overflow: "hidden",
    },
    cancel: {
      marginTop: spacing.xl,
      alignSelf: "stretch",
    },
  });
