// Large, thumb-friendly glass-aware button used for actions.

import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

export type BigButtonVariant = "silent" | "alarm" | "neutral" | "outline" | "calm";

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
      return c.glassStrong;
    case "calm":
      return c.calmBg;
  }
}

function textColorFor(theme: Theme, variant: BigButtonVariant): string {
  if (variant === "outline") return theme.colors.text;
  if (variant === "calm") return theme.colors.calmText;
  return theme.colors.onAccent;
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
  const isLightSurface = variant === "outline" || variant === "calm";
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
        isLightSurface ? styles.lightSurface : styles.solidSurface,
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
              {
                color:
                  variant === "calm"
                    ? theme.colors.muted
                    : isLightSurface
                      ? theme.colors.muted
                      : theme.colors.onAccentMuted,
              },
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
      minHeight: 64,
      paddingVertical: spacing.lg,
    },
    compact: {
      minHeight: 48,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.md,
    },
    lightSurface: {
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    solidSurface: {
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.18)",
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 5,
    },
    pressed: {
      opacity: 0.88,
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
