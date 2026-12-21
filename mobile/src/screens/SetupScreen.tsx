// First-run setup: choose a PIN and save contact numbers in SecureStore.

import { ScrollView, StyleSheet, Text } from "react-native";

import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { EMPTY_SETTINGS } from "../storage";
import { colors, spacing } from "../theme";
import type { UserSettings } from "../types";

interface SetupScreenProps {
  onSave: (settings: UserSettings) => Promise<void>;
}

export function SetupScreen({ onSave }: SetupScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>First-time setup</Text>
      <Text style={styles.intro}>
        Enter your details once. They are stored only on this phone, in the device’s secure storage.
        You can change them later in Settings.
      </Text>
      <StudentAccountLogin onSignedIn={onSave} />
      <Text style={styles.orText}>Or set up manually:</Text>
      <SettingsForm initial={EMPTY_SETTINGS} submitLabel="Save & Continue" onSave={onSave} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.text,
  },
  intro: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 20,
    marginTop: spacing.xs,
    marginBottom: spacing.md,
  },
  orText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.muted,
    marginBottom: spacing.xs,
  },
});
