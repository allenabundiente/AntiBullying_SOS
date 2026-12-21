// Home screen: Silent SOS, Loud Alarm + SOS, manual handoff, settings entry.

import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { IS_API_URL_CONFIGURED } from "../api";
import { BigButton } from "../components/BigButton";
import { HandoffSection } from "../components/HandoffSection";
import { colors, spacing } from "../theme";
import type { SosMode, UserSettings } from "../types";

interface HomeScreenProps {
  settings: UserSettings;
  notice: string | null;
  starting: boolean;
  onStart: (mode: SosMode) => void;
  onOpenSettings: () => void;
  onDismissNotice: () => void;
}

export function HomeScreen({
  settings,
  notice,
  starting,
  onStart,
  onOpenSettings,
  onDismissNotice,
}: HomeScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Anti-Bullying SOS</Text>
          <Text style={styles.subtitle}>Hi, {settings.label}. Choose an action.</Text>
        </View>
        <Pressable
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          hitSlop={10}
          style={({ pressed }) => [styles.settingsButton, pressed ? styles.pressed : null]}
        >
          <Text style={styles.settingsButtonText}>Settings</Text>
        </Pressable>
      </View>

      {!IS_API_URL_CONFIGURED ? (
        <View style={[styles.card, styles.warningCard]}>
          <Text style={styles.warningTitle}>Server address is not set</Text>
          <Text style={styles.warningText}>
            Set EXPO_PUBLIC_API_URL in mobile/.env to your computer’s LAN address (for example
            http://192.168.1.20:8000), then restart Expo. Call and SMS buttons still work.
          </Text>
        </View>
      ) : null}

      {notice ? (
        <View style={[styles.card, styles.errorCard]} accessibilityLiveRegion="polite">
          <Text style={styles.errorText}>{notice}</Text>
          <Pressable
            onPress={onDismissNotice}
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            hitSlop={8}
            style={styles.dismissButton}
          >
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
        </View>
      ) : null}

      <BigButton
        variant="silent"
        label="Silent SOS"
        sublabel="Sends your live location quietly. No sound, no flashing."
        accessibilityLabel="Start Silent SOS. Sends your live location quietly."
        onPress={() => onStart("silent")}
        disabled={starting}
        style={styles.sosButton}
      />

      <BigButton
        variant="alarm"
        label="Loud Alarm + SOS"
        sublabel="Plays a loud siren, vibrates hard, and sends your live location."
        accessibilityLabel="Start Loud Alarm and SOS. Plays a loud siren and sends your live location."
        onPress={() => onStart("alarm")}
        disabled={starting}
        style={styles.sosButton}
      />

      <HandoffSection settings={settings} />

      <Text style={styles.footer}>
        This is non-emergency demo software for a school project. It is not connected to 911, PNP, or
        any rescue service. No app can silently call 911 for you.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.text,
  },
  subtitle: {
    fontSize: 15,
    color: colors.muted,
    marginTop: 2,
  },
  settingsButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  settingsButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  pressed: {
    opacity: 0.7,
  },
  card: {
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  warningCard: {
    backgroundColor: colors.warningBg,
  },
  warningTitle: {
    fontWeight: "800",
    color: colors.warningText,
    marginBottom: 2,
  },
  warningText: {
    color: colors.warningText,
    fontSize: 13,
    lineHeight: 18,
  },
  errorCard: {
    backgroundColor: colors.errorBg,
  },
  errorText: {
    color: colors.errorText,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
  },
  dismissButton: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm,
    borderRadius: 8,
    backgroundColor: "rgba(153,27,27,0.12)",
  },
  dismissText: {
    color: colors.errorText,
    fontWeight: "700",
    fontSize: 13,
  },
  sosButton: {
    marginBottom: spacing.md,
  },
  footer: {
    fontSize: 12,
    color: colors.faint,
    textAlign: "center",
    lineHeight: 17,
    marginTop: spacing.lg,
  },
});
