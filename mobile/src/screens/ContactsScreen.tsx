// Call & Text page: hotline and saved contact shortcuts.

import { ScrollView, StyleSheet, Text, View } from "react-native";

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
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <PageHeader
        title="Call & Text"
        subtitle="Hotlines and saved contacts. The app opens your dialer or SMS app; it never calls by itself."
        onBack={onClose}
        backLabel="Home"
      />
      <View style={styles.noteCard}>
        <Text style={styles.noteTitle}>For danger now, call 911.</Text>
        <Text style={styles.noteText}>
          These buttons do not start a Silent SOS or a Loud Alarm. Use the SOS buttons on the Home
          screen to share your live location with responders.
        </Text>
      </View>
      <HandoffSection settings={settings} hideHeading />
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    noteCard: {
      backgroundColor: theme.colors.warningBg,
      borderWidth: 1,
      borderColor: theme.colors.warningBorder,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.lg,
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
