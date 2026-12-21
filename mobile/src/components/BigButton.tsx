// Large, thumb-friendly button used for SOS and handoff actions.

import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, spacing } from "../theme";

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

const BACKGROUND: Record<BigButtonVariant, string> = {
  silent: colors.silent,
  alarm: colors.alarm,
  neutral: colors.neutral,
  outline: colors.card,
};

const TEXT_COLOR: Record<BigButtonVariant, string> = {
  silent: colors.white,
  alarm: colors.white,
  neutral: colors.white,
  outline: colors.text,
};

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
        { backgroundColor: BACKGROUND[variant] },
        isOutline ? styles.outline : null,
        pressed && !disabled ? styles.pressed : null,
        disabled ? styles.disabled : null,
        style,
      ]}
    >
      <View>
        <Text
          style={[styles.label, compact ? styles.labelCompact : null, { color: TEXT_COLOR[variant] }]}
          maxFontSizeMultiplier={1.4}
        >
          {label}
        </Text>
        {sublabel ? (
          <Text
            style={[styles.sublabel, { color: isOutline ? colors.muted : "rgba(255,255,255,0.9)" }]}
            maxFontSizeMultiplier={1.3}
          >
            {sublabel}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 16,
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
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontSize: 20,
    fontWeight: "800",
    textAlign: "center",
  },
  labelCompact: {
    fontSize: 15,
    fontWeight: "700",
  },
  sublabel: {
    fontSize: 13,
    textAlign: "center",
    marginTop: 3,
  },
});
