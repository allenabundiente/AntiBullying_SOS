// Settings screen: appearance first, then account and contact details.

import { ScrollView, StyleSheet, Text } from "react-native";

import { AppearanceControls } from "../components/AppearanceControls";
import { PageHeader } from "../components/PageHeader";
import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface SettingsScreenProps {
  settings: UserSettings;
  onSave: (settings: UserSettings) => Promise<void>;
  onClose: () => void;
}

export function SettingsScreen({ settings, onSave, onClose }: SettingsScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <PageHeader
        title="Settings"
        subtitle="Appearance, test account, profile, and contacts."
        onBack={onClose}
        backLabel="Home"
      />
      <AppearanceControls />
      <Text style={styles.intro}>Profile and contacts. Changes are saved on this phone only.</Text>
      <StudentAccountLogin onSignedIn={onSave} />
      <SettingsForm initial={settings} submitLabel="Save Settings" onSave={onSave} onCancel={onClose} />
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    intro: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      marginBottom: spacing.md,
      lineHeight: theme.font(20),
    },
  });
