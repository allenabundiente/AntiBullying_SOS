// Settings screen: edit PIN, label, and contact numbers.

import { ScrollView, StyleSheet, Text } from "react-native";

import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { colors, spacing } from "../theme";
import type { UserSettings } from "../types";

interface SettingsScreenProps {
  settings: UserSettings;
  onSave: (settings: UserSettings) => Promise<void>;
  onClose: () => void;
}

export function SettingsScreen({ settings, onSave, onClose }: SettingsScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Settings</Text>
      <Text style={styles.intro}>Changes are saved on this phone only.</Text>
      <StudentAccountLogin onSignedIn={onSave} />
      <SettingsForm initial={settings} submitLabel="Save Settings" onSave={onSave} onCancel={onClose} />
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
    marginTop: spacing.xs,
  },
});
