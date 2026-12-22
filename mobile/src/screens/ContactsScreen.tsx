// Call & Text page: hotline and saved contact shortcuts.

import { StyleSheet, Text } from "react-native";

import { GlassCard, Screen } from "../components/Glass";
import { HandoffSection } from "../components/HandoffSection";
import { PageHeader } from "../components/PageHeader";
import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface ContactsScreenProps {
  settings: UserSettings;
  onClose: () => void;
}

export function ContactsScreen({ settings, onClose }: ContactsScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Screen>
      <PageHeader
        title="Call & Text"
        subtitle="The app opens your dialer or SMS app. It never calls by itself."
        onBack={onClose}
        backLabel="Home"
      />
      <GlassCard strong style={styles.noteCard}>
        <Text style={styles.noteTitle}>For danger now, call 911.</Text>
        <Text style={styles.noteText}>
          These buttons do not start a Silent SOS or a Loud Alarm. Use the SOS buttons on the Home
          screen to share your live location with responders.
        </Text>
      </GlassCard>
      <HandoffSection settings={settings} hideHeading />
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    noteCard: {
      borderRadius: radius.lg,
      marginBottom: spacing.sm,
    },
    noteTitle: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: 2,
    },
    noteText: {
      fontSize: theme.font(13),
      color: theme.colors.warningText,
      lineHeight: theme.font(18),
    },
  });
