// Form used for first-run setup and for editing settings later.
// Groups let Settings show Profile, Contacts, and PIN in separate sections.

import { useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";

import { HOTLINES } from "./HandoffSection";
import { BigButton } from "./BigButton";
import { PinField } from "./PinField";
import { PIN_PATTERN } from "../storage";
import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";

export type SettingsGroup = "profile" | "contacts" | "pin";
const ALL_GROUPS: SettingsGroup[] = ["profile", "pin", "contacts"];

interface SettingsFormProps {
  initial: UserSettings;
  submitLabel: string;
  onSave: (settings: UserSettings) => Promise<void>;
  onCancel?: () => void;
  groups?: SettingsGroup[];
}

interface FormErrors {
  label?: string;
  studentId?: string;
  pin?: string;
  confirmPin?: string;
  trustedContact?: string;
  campusSecurity?: string;
  barangayDesk?: string;
}

function phoneError(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const digits = trimmed.replace(/[^\d]/g, "");
  if (digits.length < 7 || digits.length > 15 || !/^[+\d][\d\s-]*$/.test(trimmed)) {
    return "Enter a valid number (7-15 digits), or leave this blank.";
  }
  return undefined;
}

export function SettingsForm({
  initial,
  submitLabel,
  onSave,
  onCancel,
  groups = ALL_GROUPS,
}: SettingsFormProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [label, setLabel] = useState(initial.label);
  const [studentId, setStudentId] = useState(initial.studentId);
  const [pin, setPin] = useState(initial.pin);
  const [confirmPin, setConfirmPin] = useState(initial.pin);
  const [trustedContact, setTrustedContact] = useState(initial.trustedContact);
  const [campusSecurity, setCampusSecurity] = useState(initial.campusSecurity);
  const [barangayDesk, setBarangayDesk] = useState(initial.barangayDesk);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const has = (group: SettingsGroup): boolean => groups.includes(group);

  const submit = async (): Promise<void> => {
    const nextErrors: FormErrors = {};
    const cleanLabel = label.trim().replace(/\s+/g, " ");
    if (has("profile")) {
      if (!cleanLabel) nextErrors.label = "Enter a display label, for example \"Grade 9 - Ana\".";
      else if (cleanLabel.length > 60) nextErrors.label = "Keep the label under 60 characters.";

      const cleanStudentId = studentId.replace(/\s+/g, "");
      if (cleanStudentId && !/^[A-Za-z0-9-]{3,40}$/.test(cleanStudentId)) {
        nextErrors.studentId = "Use 3 to 40 letters, numbers, or dashes, or leave this blank.";
      }
    }

    if (has("pin")) {
      if (!PIN_PATTERN.test(pin)) nextErrors.pin = "Use 4 to 8 digits.";
      else if (pin !== confirmPin) nextErrors.confirmPin = "The PINs do not match.";
    }

    if (has("contacts")) {
      const trustedErr = phoneError(trustedContact);
      if (trustedErr) nextErrors.trustedContact = trustedErr;
      const campusErr = phoneError(campusSecurity);
      if (campusErr) nextErrors.campusSecurity = campusErr;
      const barangayErr = phoneError(barangayDesk);
      if (barangayErr) nextErrors.barangayDesk = barangayErr;
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await onSave({
        ...initial,
        ...(has("profile")
          ? { label: cleanLabel, studentId: studentId.replace(/\s+/g, "") }
          : {}),
        ...(has("pin") ? { pin } : {}),
        ...(has("contacts")
          ? {
              trustedContact: trustedContact.trim(),
              campusSecurity: campusSecurity.trim(),
              barangayDesk: barangayDesk.trim(),
            }
          : {}),
      });
    } catch {
      Alert.alert("Could not save settings", "Device storage is not available. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.form}>
      {has("profile") ? (
        <>
          <Text style={styles.fieldLabel}>Display label (shown to responders)</Text>
          <TextInput
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. Grade 9 - Ana"
            placeholderTextColor={theme.colors.faint}
            maxLength={60}
            autoCapitalize="words"
            accessibilityLabel="Display label shown to responders"
            style={styles.input}
          />
          {errors.label ? <Text style={styles.error}>{errors.label}</Text> : null}

          <Text style={styles.fieldLabel}>Student ID number (optional)</Text>
          <TextInput
            value={studentId}
            onChangeText={setStudentId}
            placeholder="e.g. 2026-00123"
            placeholderTextColor={theme.colors.faint}
            autoCapitalize="characters"
            maxLength={40}
            accessibilityLabel="Student ID number, optional"
            accessibilityHint="Stored on this phone. Sent only when you tap Attach ID during an SOS."
            style={styles.input}
          />
          <Text style={styles.help}>
            Used only if you tap Attach ID during an SOS. Responders see only the last 4 characters.
            Never enter a PhilSys number here.
          </Text>
          {errors.studentId ? <Text style={styles.error}>{errors.studentId}</Text> : null}
        </>
      ) : null}

      {has("pin") ? (
        <>
          <Text style={styles.fieldLabel}>SOS PIN (4 to 8 digits)</Text>
          <Text style={styles.help}>
            You choose this PIN. You need it to stop an SOS. Do not share it. It is stored on this phone
            only.
          </Text>
          <PinField
            value={pin}
            onChangeText={setPin}
            placeholder="Enter PIN"
            accessibilityLabel="Choose your SOS PIN"
            style={styles.pinInput}
          />
          {errors.pin ? <Text style={styles.error}>{errors.pin}</Text> : null}
          <Text style={styles.fieldLabel}>Confirm PIN</Text>
          <PinField
            value={confirmPin}
            onChangeText={setConfirmPin}
            placeholder="Repeat PIN"
            accessibilityLabel="Confirm your SOS PIN"
            style={styles.pinInput}
          />
          {errors.confirmPin ? <Text style={styles.error}>{errors.confirmPin}</Text> : null}
        </>
      ) : null}

      {has("contacts") ? (
        <>
          <Text style={styles.fieldLabel}>Trusted contact (parent, guardian, or friend)</Text>
          <TextInput
            value={trustedContact}
            onChangeText={setTrustedContact}
            placeholder="e.g. 09171234567"
            placeholderTextColor={theme.colors.faint}
            keyboardType="phone-pad"
            maxLength={20}
            accessibilityLabel="Trusted contact phone number"
            style={styles.input}
          />
          {errors.trustedContact ? <Text style={styles.error}>{errors.trustedContact}</Text> : null}

          <Text style={styles.fieldLabel}>School / campus security desk</Text>
          <TextInput
            value={campusSecurity}
            onChangeText={setCampusSecurity}
            placeholder="e.g. 09181234567"
            placeholderTextColor={theme.colors.faint}
            keyboardType="phone-pad"
            maxLength={20}
            accessibilityLabel="School or campus security phone number"
            style={styles.input}
          />
          {errors.campusSecurity ? <Text style={styles.error}>{errors.campusSecurity}</Text> : null}

          <Text style={styles.fieldLabel}>Barangay / tanod desk</Text>
          <TextInput
            value={barangayDesk}
            onChangeText={setBarangayDesk}
            placeholder="e.g. (02) 8123-4567"
            placeholderTextColor={theme.colors.faint}
            keyboardType="phone-pad"
            maxLength={20}
            accessibilityLabel="Barangay or tanod desk phone number"
            style={styles.input}
          />
          {errors.barangayDesk ? <Text style={styles.error}>{errors.barangayDesk}</Text> : null}

          <View style={styles.hotlineBox}>
            <Text style={styles.hotlineTitle}>Built-in hotline shortcuts</Text>
            <Text style={styles.hotlineText}>
              Call 911 (national emergency){"\n"}
              Call PNP {HOTLINES.pnpHotline} (Philippine National Police){"\n"}
              PNP text hotline: {HOTLINES.pnpSms}
            </Text>
            <Text style={styles.hotlineNote}>
              Find these shortcuts in the menu, at the bottom of the screen. The app opens your dialer
              or SMS app; it never calls by itself.
            </Text>
          </View>
        </>
      ) : null}

      <BigButton
        label={saving ? "Saving..." : submitLabel}
        onPress={() => {
          void submit();
        }}
        disabled={saving}
        accessibilityLabel={submitLabel}
        style={styles.submit}
      />
      {onCancel ? (
        <BigButton
          label="Cancel"
          variant="outline"
          compact
          onPress={onCancel}
          accessibilityLabel="Cancel and go back"
          style={styles.cancel}
        />
      ) : null}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    form: {
      gap: spacing.xs,
    },
    fieldLabel: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.muted,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    help: {
      fontSize: theme.font(13),
      color: theme.colors.faint,
      lineHeight: theme.font(18),
      marginBottom: spacing.xs,
    },
    input: {
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: radius.md,
      backgroundColor: theme.colors.inputBg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: theme.font(17),
      color: theme.colors.text,
      minHeight: 52,
    },
    pinInput: {
      marginBottom: spacing.xs,
    },
    error: {
      color: theme.colors.errorText,
      fontSize: theme.font(13),
      fontWeight: "600",
      marginTop: spacing.xs,
    },
    hotlineBox: {
      backgroundColor: theme.colors.warningBg,
      borderWidth: 1,
      borderColor: theme.colors.warningBorder,
      borderRadius: radius.md,
      padding: spacing.md,
      marginTop: spacing.lg,
    },
    hotlineTitle: {
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: spacing.xs,
    },
    hotlineText: {
      color: theme.colors.warningText,
      fontSize: theme.font(14),
      lineHeight: theme.font(21),
      fontWeight: "600",
    },
    hotlineNote: {
      color: theme.colors.warningText,
      fontSize: theme.font(12),
      lineHeight: theme.font(17),
      marginTop: spacing.sm,
    },
    submit: {
      marginTop: spacing.lg,
    },
    cancel: {
      marginTop: spacing.sm,
    },
  });
