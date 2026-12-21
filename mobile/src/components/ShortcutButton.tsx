// Small shortcut card on the Home screen. Opens another page.

import { Pressable, StyleSheet, Text } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

interface ShortcutButtonProps {
  label: string;
  hint: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
}

export function ShortcutButton({
  label,
  hint,
  accessibilityLabel,
  onPress,
  disabled = false,
}: ShortcutButtonProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.card,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.hint}>{hint}</Text>
    </Pressable>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      flex: 1,
      minHeight: 66,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.sm + 2,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
      justifyContent: "center",
    },
    pressed: {
      opacity: 0.72,
    },
    disabled: {
      opacity: 0.5,
    },
    label: {
      fontSize: theme.font(13),
      fontWeight: "800",
      color: theme.colors.text,
      lineHeight: theme.font(17),
    },
    hint: {
      fontSize: theme.font(11),
      color: theme.colors.faint,
      lineHeight: theme.font(15),
      marginTop: 2,
    },
  });
