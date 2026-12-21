// First-run setup: choose a PIN and save contact numbers in SecureStore.

import { ScrollView, StyleSheet, Text } from "react-native";

import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { EMPTY_SETTINGS } from "../storage";
import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface SetupScreenProps {
  onSave: (settings: UserSettings) => Promise<void>;
}

export function SetupScreen({ onSave }: SetupScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title} accessibilityRole="header">
        First-time setup
      </Text>
      <Text style={styles.intro}>
        Enter your details once. They are stored only on this phone, in the device’s secure storage.
        You can change them later in Settings, along with theme and text size.
      </Text>
      <StudentAccountLogin onSignedIn={onSave} />
      <Text style={styles.orText}>Or set up manually:</Text>
      <SettingsForm initial={EMPTY_SETTINGS} submitLabel="Save & Continue" onSave={onSave} />
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    title: {
      fontSize: theme.font(26),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: -0.3,
    },
    intro: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      lineHeight: theme.font(20),
      marginTop: spacing.xs,
      marginBottom: spacing.md,
    },
    orText: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.muted,
      marginBottom: spacing.xs,
    },
  });
