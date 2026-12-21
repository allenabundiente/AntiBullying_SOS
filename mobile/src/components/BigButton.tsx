// Large, thumb-friendly button used for SOS and shortcut actions.

import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

export type BigButtonVariant = "silent" | "alarm" | "neutral" | "outline";

interface BigButtonProps {
  label: string;
  sublabel?: string;
  onPress: () => void;
  variant?: BigButtonVariant;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}

function backgroundFor(theme: Theme, variant: BigButtonVariant): string {
  const c = theme.colors;
  switch (variant) {
    case "silent":
      return c.silent;
    case "alarm":
      return c.alarm;
    case "neutral":
      return c.neutral;
    case "outline":
      return c.card;
  }
}

function textColorFor(theme: Theme, variant: BigButtonVariant): string {
  return variant === "outline" ? theme.colors.text : theme.colors.onAccent;
}

export function BigButton({
  label,
  sublabel,
  onPress,
  variant = "neutral",
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  compact = false,
  style,
}: BigButtonProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isOutline = variant === "outline";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.large,
        { backgroundColor: backgroundFor(theme, variant) },
        isOutline ? styles.outline : null,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      <View>
        <Text
          style={[styles.label, compact ? styles.labelCompact : null, { color: textColorFor(theme, variant) }]}
          maxFontSizeMultiplier={1.4}
        >
          {label}
        </Text>
        {sublabel ? (
          <Text
            style={[
              styles.sublabel,
              { color: isOutline ? theme.colors.muted : theme.colors.onAccentMuted },
            ]}
            maxFontSizeMultiplier={1.3}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      borderRadius: radius.lg,
      paddingHorizontal: spacing.lg,
      justifyContent: "center",
      alignItems: "center",
    },
    large: {
      minHeight: 76,
      paddingVertical: spacing.lg,
    },
    compact: {
      minHeight: 56,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.sm,
    },
    outline: {
      borderWidth: 1.5,
      borderColor: theme.colors.border,
    },
    pressed: {
      opacity: 0.85,
      transform: [{ scale: 0.99 }],
    },
    disabled: {
      opacity: 0.5,
    },
    label: {
      fontSize: theme.font(20),
      fontWeight: "800",
      textAlign: "center",
    },
    labelCompact: {
      fontSize: theme.font(15),
      fontWeight: "700",
    },
    sublabel: {
      fontSize: theme.font(13),
      textAlign: "center",
      marginTop: 3,
      lineHeight: theme.font(18),
    },
  });
