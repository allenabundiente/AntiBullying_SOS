// Manual handoff: one-tap tel:/sms: shortcuts. Apps cannot place emergency
// calls by themselves, so the phone's dialer or SMS app always opens.

import { useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { getQuickPoint } from "../location";
import { useThemedStyles } from "../ThemeContext";
import { osmLink, spacing, type Theme } from "../theme";
import type { UserSettings } from "../types";
import { BigButton } from "./BigButton";

/** Fixed Philippine hotline shortcuts, pre-filled for every student. */
export const HOTLINES = {
  nationalEmergency: "911",
  pnpHotline: "117",
  pnpSms: "0917-847-5757",
} as const;

interface HandoffSectionProps {
  settings: UserSettings;
  hideHeading?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Keep digits and an optional leading "+". */
function sanitizeNumber(raw: string): string {
  const trimmed = raw.trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  const digits = trimmed.replace(/[^\d]/g, "");
  return digits.length > 0 ? `${plus}${digits}` : "";
}

export function HandoffSection({ settings, hideHeading = false, style }: HandoffSectionProps) {
  const styles = useThemedStyles(createStyles);
  const [sendingSms, setSendingSms] = useState(false);

  const openUrl = async (url: string, failureTitle: string, failureMessage: string): Promise<void> => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(failureTitle, failureMessage);
    }
  };

  const call = (name: string, rawNumber: string, missingHint: string): void => {
    const number = sanitizeNumber(rawNumber);
    if (!number) {
      Alert.alert(`${name}: no number saved`, missingHint);
      return;
    }
    void openUrl(`tel:${number}`, "Could not open the dialer", `Dial ${number} manually on your phone.`);
  };

  const smsTrustedContact = async (): Promise<void> => {
    const number = sanitizeNumber(settings.trustedContact);
    if (!number) {
      Alert.alert("No trusted contact saved", "Add a trusted contact number in Settings first.");
      return;
    }
    if (sendingSms) return;
    setSendingSms(true);
    try {
      // Best-effort location for the message. The SMS still works without it.
      const point = await getQuickPoint();
      const body = point
        ? `SOS (Non-Emergency Demo Software): I need help. My location: ${point.lat.toFixed(5)}, ${point.lng.toFixed(5)} - ${osmLink(point.lat, point.lng)}`
        : "SOS (Non-Emergency Demo Software): I need help. Please call me.";
      // iOS expects "&body=" after the number, Android expects "?body=".
      const separator = Platform.OS === "ios" ? "&" : "?";
      const url = `sms:${number}${separator}body=${encodeURIComponent(body)}`;
      await openUrl(url, "Could not open the SMS app", `Text ${number} manually on your phone.`);
    } finally {
      setSendingSms(false);
    }
  };

  return (
    <View style={[styles.wrap, hideHeading ? styles.noHeading : null, style]}>
      {!hideHeading ? (
        <>
          <Text style={styles.heading}>Call or text for help</Text>
          <Text style={styles.hint}>
            These buttons open your phone’s dialer or SMS app. Nothing is sent automatically.
          </Text>
        </>
      ) : null}

      <View style={styles.row}>
        <BigButton
          compact
          variant="outline"
          label="Call 911"
          accessibilityLabel="Call 911 national emergency hotline"
          accessibilityHint="Opens the phone dialer with 911"
          onPress={() => call("Call 911", HOTLINES.nationalEmergency, "")}
          style={styles.half}
        />
        <BigButton
          compact
          variant="outline"
          label="Call PNP 117"
          accessibilityLabel="Call PNP hotline 117"
          accessibilityHint="Opens the phone dialer with 117"
          onPress={() => call("Call PNP 117", HOTLINES.pnpHotline, "")}
          style={styles.half}
        />
        <BigButton
          compact
          variant="outline"
          label="Call Campus Security"
          accessibilityLabel="Call campus or school security"
          accessibilityHint="Opens the phone dialer with the campus security number from Settings"
          onPress={() =>
            call(
              "Campus Security",
              settings.campusSecurity,
              "Add the campus security number in Settings to use this shortcut."
            )
          }
          style={styles.half}
        />
        <BigButton
          compact
          variant="outline"
          label="Call Barangay Desk"
          accessibilityLabel="Call barangay or tanod desk"
          accessibilityHint="Opens the phone dialer with the barangay desk number from Settings"
          onPress={() =>
            call(
              "Barangay Desk",
              settings.barangayDesk,
              "Add the barangay or tanod desk number in Settings to use this shortcut."
            )
          }
          style={styles.half}
        />
      </View>

      <BigButton
        compact
        variant="outline"
        label={sendingSms ? "Opening SMS..." : "SMS Trusted Contact"}
        sublabel={
          settings.trustedContact.trim()
            ? `To ${settings.trustedContact.trim()} - message includes your coordinates and map link when location is on`
            : "No trusted contact saved yet - add one in Settings"
        }
        accessibilityLabel="Send SMS to trusted contact"
        accessibilityHint="Opens the SMS app with a pre-filled SOS message"
        onPress={() => {
          void smsTrustedContact();
        }}
        disabled={sendingSms}
        style={styles.full}
      />

      <Text style={styles.small}>
        PNP text hotline: {HOTLINES.pnpSms}. Dial 911 for a real emergency.
      </Text>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      marginTop: spacing.xl,
    },
    noHeading: {
      marginTop: 0,
    },
    heading: {
      fontSize: theme.font(17),
      fontWeight: "800",
      color: theme.colors.text,
      marginBottom: spacing.xs,
    },
    hint: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      marginBottom: spacing.md,
      lineHeight: theme.font(18),
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    half: {
      flexGrow: 1,
      flexBasis: "47%",
    },
    full: {
      marginTop: spacing.sm,
    },
    small: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      marginTop: spacing.md,
      textAlign: "center",
      lineHeight: theme.font(17),
    },
  });
