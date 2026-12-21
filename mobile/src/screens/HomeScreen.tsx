// Home screen: SOS buttons first, then shortcuts to other pages.

import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { IS_API_URL_CONFIGURED } from "../api";
import { BigButton } from "../components/BigButton";
import { ShortcutButton } from "../components/ShortcutButton";
import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { SosMode, UserSettings } from "../types";

interface HomeScreenProps {
  settings: UserSettings;
  notice: string | null;
  starting: boolean;
  onStart: (mode: SosMode, isDrill: boolean) => void;
  onOpenSettings: () => void;
  onOpenChat: () => void;
  onOpenContacts: () => void;
  onDismissNotice: () => void;
}

export function HomeScreen({
  settings,
  notice,
  starting,
  onStart,
  onOpenSettings,
  onOpenChat,
  onOpenContacts,
  onDismissNotice,
}: HomeScreenProps) {
  const styles = useThemedStyles(createStyles);
  const [drillMode, setDrillMode] = useState(false);
  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Anti-Bullying SOS
        </Text>
        <Text style={styles.subtitle}>Hi, {settings.label}. For danger now, press an SOS button.</Text>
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
        variant={drillMode ? "outline" : "silent"}
        label={drillMode ? "Test Silent Drill" : "Silent SOS"}
        sublabel={
          drillMode
            ? "Practice run. No alert is sent to responders."
            : "Sends your live location quietly. No sound, no flashing."
        }
        accessibilityLabel={
          drillMode
            ? "Start Test Silent Drill. Practice run, no responder alert."
            : "Start Silent SOS. Sends your live location quietly."
        }
        onPress={() => onStart("silent", drillMode)}
        disabled={starting}
        style={styles.sosButton}
      />

      <BigButton
        variant="alarm"
        label={drillMode ? "Test Loud Alarm Drill" : "Loud Alarm + SOS"}
        sublabel={
          drillMode
            ? "Practice siren only. NO alert is sent to responders."
            : "Plays a loud siren, vibrates hard, and sends your live location."
        }
        accessibilityLabel={
          drillMode
            ? "Start Test Loud Alarm Drill. Practice siren, no responder alert."
            : "Start Loud Alarm and SOS. Plays a loud siren and sends your live location."
        }
        onPress={() => onStart("alarm", drillMode)}
        disabled={starting}
        style={styles.sosButton}
      />

      <View style={[styles.card, styles.drillCard]}>
        <Pressable
          onPress={() => setDrillMode(!drillMode)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: drillMode, disabled: starting }}
          accessibilityLabel="Test drill mode. No responder alert is sent."
          hitSlop={8}
          style={styles.drillToggleRow}
          disabled={starting}
        >
          <View style={[styles.checkbox, drillMode ? styles.checkboxOn : null]}>
            {drillMode ? <Text style={styles.checkmark}>✓</Text> : null}
          </View>
          <Text style={styles.drillToggleText}>Test drill mode (no responder alert)</Text>
        </Pressable>
        {drillMode ? (
          <Text style={styles.drillWarning} accessibilityLiveRegion="polite">
            TEST DRILL MODE ON. No Telegram or ntfy alert will be sent. Use this only for practice.
          </Text>
        ) : null}
      </View>

      <Text style={styles.shortcutHeading}>More help</Text>
      <View style={styles.shortcuts}>
        <ShortcutButton
          label="Call & Text"
          hint="Hotlines"
          accessibilityLabel="Open Call and Text shortcuts"
          onPress={onOpenContacts}
          disabled={starting}
        />
        <ShortcutButton
          label="SOS Buddy"
          hint="Ask a question"
          accessibilityLabel="Open SOS Buddy safety chat"
          onPress={onOpenChat}
          disabled={starting}
        />
        <ShortcutButton
          label="Settings"
          hint="Theme & account"
          accessibilityLabel="Open settings for appearance, account, and contacts"
          onPress={onOpenSettings}
          disabled={starting}
        />
      </View>

      <Text style={styles.footer}>
        This is non-emergency demo software for a school project. It is not connected to 911, PNP, or
        any rescue service. No app can silently call 911 for you.
      </Text>
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    header: {
      marginBottom: spacing.lg,
    },
    title: {
      fontSize: theme.font(26),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: -0.3,
    },
    subtitle: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      marginTop: 3,
      lineHeight: theme.font(19),
    },
    card: {
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
      borderWidth: 1,
    },
    warningCard: {
      backgroundColor: theme.colors.warningBg,
      borderColor: theme.colors.warningBorder,
    },
    warningTitle: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: 2,
    },
    warningText: {
      color: theme.colors.warningText,
      fontSize: theme.font(13),
      lineHeight: theme.font(18),
    },
    errorCard: {
      backgroundColor: theme.colors.errorBg,
      borderColor: theme.colors.errorBorder,
    },
    errorText: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      lineHeight: theme.font(20),
      fontWeight: "600",
    },
    dismissButton: {
      alignSelf: "flex-start",
      marginTop: spacing.sm,
      paddingVertical: 4,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.errorBorder,
    },
    dismissText: {
      color: theme.colors.errorText,
      fontWeight: "700",
      fontSize: theme.font(13),
    },
    drillCard: {
      backgroundColor: theme.colors.drillBg,
      borderColor: theme.colors.drillBorder,
      marginBottom: spacing.lg,
    },
    drillToggleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      minHeight: 32,
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 6,
      borderWidth: 2,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxOn: {
      backgroundColor: theme.colors.drill,
      borderColor: theme.colors.drill,
    },
    checkmark: {
      color: theme.colors.onAccent,
      fontSize: theme.font(15),
      fontWeight: "900",
      lineHeight: theme.font(18),
    },
    drillToggleText: {
      flex: 1,
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.drillText,
      lineHeight: theme.font(19),
    },
    drillWarning: {
      marginTop: spacing.sm,
      fontSize: theme.font(13),
      fontWeight: "700",
      color: theme.colors.drillText,
      lineHeight: theme.font(18),
    },
    shortcutHeading: {
      fontSize: theme.font(12),
      fontWeight: "800",
      letterSpacing: 0.7,
      textTransform: "uppercase",
      color: theme.colors.faint,
      marginBottom: spacing.sm,
    },
    shortcuts: {
      flexDirection: "row",
      gap: spacing.sm,
    },
    sosButton: {
      marginBottom: spacing.md,
    },
    footer: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      textAlign: "center",
      lineHeight: theme.font(17),
      marginTop: spacing.xl,
    },
  });
