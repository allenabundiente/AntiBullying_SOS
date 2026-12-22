// Settings screen with collapsible groups: Appearance, Profile, Contacts, Account.

import { useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { AppearanceControls } from "../components/AppearanceControls";
import { BigButton } from "../components/BigButton";
import { Collapsible } from "../components/Collapsible";
import { PageHeader } from "../components/PageHeader";
import { SettingsForm } from "../components/SettingsForm";
import { StudentAccountLogin } from "../components/StudentAccountLogin";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

interface SettingsScreenProps {
  settings: UserSettings;
  onSave: (settings: UserSettings) => Promise<void>;
  onClose: () => void;
  onLogout: () => void;
}

export function SettingsScreen({ settings, onSave, onClose, onLogout }: SettingsScreenProps) {
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const [savedTick, setSavedTick] = useState(0);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Remount each group form when the saved settings change (for example after
  // signing in with a test student account).
  const formKey = [
    settings.label,
    settings.studentId,
    settings.pin,
    settings.trustedContact,
    settings.campusSecurity,
    settings.barangayDesk,
  ].join("|");

  const saveGroup = async (next: UserSettings): Promise<void> => {
    await onSave(next);
    setSavedTick((value) => value + 1);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSavedTick(0), 2500);
  };

  return (
    <View style={styles.screen}>
      <PageHeader
        title="Settings"
        subtitle="Appearance, profile, contacts, and account."
        onBack={onClose}
        backLabel="Home"
      />
      {savedTick > 0 ? (
        <Text style={styles.savedText} accessibilityLiveRegion="polite">
          Saved on this phone.
        </Text>
      ) : null}

      <Collapsible title="Appearance" summary="Theme, text size, and colors" defaultOpen reducedMotion={reducedMotion}>
        <AppearanceControls hideHeading />
      </Collapsible>

      <Collapsible title="Profile" summary="Display name and student ID" reducedMotion={reducedMotion}>
        <SettingsForm
          key={`profile-${formKey}`}
          initial={settings}
          groups={["profile"]}
          submitLabel="Save profile"
          onSave={saveGroup}
        />
      </Collapsible>

      <Collapsible title="Contacts" summary="Trusted contact, campus, and barangay numbers" reducedMotion={reducedMotion}>
        <SettingsForm
          key={`contacts-${formKey}`}
          initial={settings}
          groups={["contacts"]}
          submitLabel="Save contacts"
          onSave={saveGroup}
        />
      </Collapsible>

      <Collapsible title="Account" summary="SOS PIN, test account, and log out" reducedMotion={reducedMotion}>
        <SettingsForm
          key={`pin-${formKey}`}
          initial={settings}
          groups={["pin"]}
          submitLabel="Save PIN"
          onSave={saveGroup}
        />
        <Text style={styles.subheading}>Test student account</Text>
        <StudentAccountLogin onSignedIn={saveGroup} />
        <Text style={styles.logoutHelp}>
          Logging out clears your profile, PIN, and session from this phone and returns to the login
          screen.
        </Text>
        <BigButton
          variant="alarm"
          compact
          label="Log out"
          sublabel="Clears this phone and returns to login"
          accessibilityLabel="Log out of the student app"
          accessibilityHint="Asks for confirmation first. Stops location tracking if an SOS is active."
          onPress={onLogout}
          style={styles.logoutButton}
        />
      </Collapsible>

      <Text style={styles.footer}>
        Non-Emergency Demo Software. Call 911 directly for a real emergency.
      </Text>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    savedText: {
      fontSize: theme.font(13),
      fontWeight: "700",
      color: theme.colors.success,
      marginBottom: spacing.sm,
    },
    subheading: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.text,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    logoutHelp: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    logoutButton: {
      marginTop: spacing.xs,
    },
    footer: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      textAlign: "center",
      lineHeight: theme.font(17),
      marginTop: spacing.md,
      marginBottom: spacing.xxl * 2 + 56,
    },
  });
