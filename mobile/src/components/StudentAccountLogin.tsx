// Sign in with a demo student account and fill the local settings.

import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, studentLogin } from "../api";
import { PIN_PATTERN } from "../storage";
import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";
import { BigButton } from "./BigButton";
import { PinField } from "./PinField";

interface StudentAccountLoginProps {
  onSignedIn: (settings: UserSettings) => Promise<void>;
}

export function StudentAccountLogin({ onSignedIn }: StudentAccountLoginProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (): Promise<void> => {
    if (busy) return;
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername) {
      setError("Enter your student username.");
      return;
    }
    if (!PIN_PATTERN.test(pin)) {
      setError("Enter your 4 to 8 digit account PIN.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await studentLogin(cleanUsername, pin);
      const profile = response.profile;
      await onSignedIn({
        pin,
        label: profile.label,
        trustedContact: profile.trusted_contact ?? "",
        campusSecurity: profile.campus_security ?? "",
        barangayDesk: profile.barangay_desk ?? "",
        studentId: profile.student_id ?? "",
      });
    } catch (caught) {
      if (caught instanceof ApiError) {
        setError(caught.status === 401 ? "Incorrect username or PIN." : caught.message);
      } else {
        setError("Could not save the profile on this device. Please try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Test student account</Text>
      <Text style={styles.help}>
        Sign in with a demo student account. Your SOS PIN is the same PIN as the account. You can
        still set up manually below.
      </Text>

      <Text style={styles.label}>Username</Text>
      <TextInput
        value={username}
        onChangeText={(text) => {
          setUsername(text);
          if (error) setError(null);
        }}
        placeholder="e.g. ana"
        placeholderTextColor={theme.colors.faint}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={40}
        editable={!busy}
        accessibilityLabel="Student account username"
        style={styles.input}
      />

      <Text style={styles.label}>Account PIN</Text>
      <PinField
        value={pin}
        onChangeText={(text) => {
          setPin(text);
          if (error) setError(null);
        }}
        placeholder="Account PIN"
        accessibilityLabel="Student account PIN"
        editable={!busy}
        onSubmitEditing={() => {
          void signIn();
        }}
      />
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="assertive">
          {error}
        </Text>
      ) : null}
      <BigButton
        compact
        variant="outline"
        label={busy ? "Signing in..." : "Sign in and load profile"}
        accessibilityLabel="Sign in with student account and load profile"
        onPress={() => {
          void signIn();
        }}
        disabled={busy}
        style={styles.button}
      />
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    title: {
      fontSize: theme.font(16),
      fontWeight: "800",
      color: theme.colors.text,
      marginBottom: 2,
    },
    help: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
      marginBottom: spacing.sm,
    },
    label: {
      fontSize: theme.font(13),
      fontWeight: "700",
      color: theme.colors.muted,
      marginTop: spacing.xs,
      marginBottom: spacing.xs,
    },
    input: {
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      borderRadius: radius.md,
      backgroundColor: theme.colors.card,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: theme.font(16),
      color: theme.colors.text,
      minHeight: 48,
    },
    error: {
      color: theme.colors.errorText,
      fontSize: theme.font(13),
      fontWeight: "600",
      marginTop: spacing.sm,
    },
    button: {
      marginTop: spacing.md,
    },
  });
