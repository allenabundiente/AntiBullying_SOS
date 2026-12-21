// Home screen: Silent SOS, Loud Alarm + SOS, manual handoff, settings entry.

import { useState } from "react";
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
  onStart: (mode: SosMode, isDrill: boolean) => void;
  onOpenSettings: () => void;
  onOpenChat: () => void;
  onDismissNotice: () => void;
}

export function HomeScreen({
  settings,
  notice,
  starting,
  onStart,
  onOpenSettings,
  onOpenChat,
  onDismissNotice,
}: HomeScreenProps) {
  const [drillMode, setDrillMode] = useState(false);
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
        compact
        variant="outline"
        label="Ask a Safety Question"
        sublabel="Chat with SOS Buddy about bullying or feeling unsafe. Not an emergency service."
        accessibilityLabel="Ask a safety question to SOS Buddy"
        accessibilityHint="Opens a chat for questions about bullying, being followed, or nearby help"
        onPress={onOpenChat}
        disabled={starting}
        style={styles.chatButton}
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
  drillCard: {
    backgroundColor: colors.drillBg,
    borderWidth: 1,
    borderColor: "#7dd3fc",
    marginBottom: spacing.md,
  },
  drillToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: {
    backgroundColor: colors.drill,
    borderColor: colors.drill,
  },
  checkmark: {
    color: colors.white,
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 18,
  },
  drillToggleText: {
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    color: colors.drillText,
  },
  drillWarning: {
    marginTop: spacing.sm,
    fontSize: 13,
    fontWeight: "700",
    color: colors.drillText,
    lineHeight: 18,
  },
  chatButton: {
    marginBottom: spacing.md,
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
