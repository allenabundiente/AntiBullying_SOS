// First-run manual setup: choose a PIN and save contact numbers in SecureStore.

import { StyleSheet, Text } from "react-native";

import { GlassCard, Screen } from "../components/Glass";
import { PageHeader } from "../components/PageHeader";
import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { EMPTY_SETTINGS } from "../storage";
import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface SetupScreenProps {
  onSave: (settings: UserSettings) => Promise<void>;
  onBack?: () => void;
}

export function SetupScreen({ onSave, onBack }: SetupScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Screen>
      <PageHeader
        title="First-time setup"
        subtitle="Enter your details once. They are saved only on this phone."
        onBack={onBack}
        backLabel="Login"
      />
      <GlassCard strong style={styles.card}>
        <StudentAccountLogin onSignedIn={onSave} />
      </GlassCard>
      <Text style={styles.orText}>Or set up manually:</Text>
      <GlassCard strong>
        <SettingsForm initial={EMPTY_SETTINGS} submitLabel="Save & Continue" onSave={onSave} />
      </GlassCard>
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      marginBottom: spacing.md,
    },
    orText: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.muted,
      marginBottom: spacing.sm,
      marginTop: spacing.xs,
    },
  });
