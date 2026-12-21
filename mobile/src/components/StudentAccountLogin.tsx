// Sign in with a demo student account and fill the local settings.

import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError, studentLogin } from "../api";
import { PIN_PATTERN } from "../storage";
import { colors, spacing } from "../theme";
import type { UserSettings } from "../types";
import { BigButton } from "./BigButton";
import { PinField } from "./PinField";

interface StudentAccountLoginProps {
  onSignedIn: (settings: UserSettings) => Promise<void>;
}

export function StudentAccountLogin({ onSignedIn }: StudentAccountLoginProps) {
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
        placeholderTextColor={colors.faint}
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

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 2,
  },
  help: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.muted,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 16,
    color: colors.text,
    minHeight: 48,
  },
  error: {
    color: colors.errorText,
    fontSize: 13,
    fontWeight: "600",
    marginTop: spacing.sm,
  },
  button: {
    marginTop: spacing.md,
  },
});
