// Sign-in gate for the student app. Shown first and again after log out.

import { StyleSheet, Text } from "react-native";

import { BigButton } from "../components/BigButton";
import { GlassCard, Screen } from "../components/Glass";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface LoginScreenProps {
  onSignedIn: (settings: UserSettings) => Promise<void>;
  onManualSetup: () => void;
  notice?: string | null;
}

export function LoginScreen({ onSignedIn, onManualSetup, notice }: LoginScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Screen contentStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        Anti-Bullying SOS
      </Text>
      <Text style={styles.intro}>
        Sign in with your student account, or set up this phone by hand.
      </Text>
      {notice ? (
        <GlassCard strong style={styles.notice}>
          <Text style={styles.noticeText} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        </GlassCard>
      ) : null}
      <GlassCard strong style={styles.card}>
        <StudentAccountLogin onSignedIn={onSignedIn} />
      </GlassCard>
      <BigButton
        variant="outline"
        label="Set up manually"
        sublabel="Choose your own PIN and contact numbers on this phone"
        accessibilityLabel="Set up manually on this phone"
        onPress={onManualSetup}
        style={styles.manual}
      />
      <Text style={styles.footer}>
        This is non-emergency demo software for a school project. It is not connected to 911, PNP, or
        any rescue service. Dial 911 for a real emergency.
      </Text>
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      paddingTop: spacing.xl,
    },
    title: {
      fontSize: theme.font(26),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: -0.3,
    },
    intro: {
      fontSize: theme.font(15),
      color: theme.colors.muted,
      lineHeight: theme.font(21),
      marginTop: spacing.xs,
      marginBottom: spacing.lg,
    },
    notice: {
      marginBottom: spacing.md,
    },
    noticeText: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.success,
    },
    card: {
      marginBottom: spacing.md,
    },
    manual: {
      marginTop: spacing.xs,
    },
    footer: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      textAlign: "center",
      lineHeight: theme.font(17),
      marginTop: spacing.xl,
    },
  });
