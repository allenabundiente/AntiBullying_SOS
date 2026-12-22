// Large circular SOS control. The student must press and hold for 1.5 seconds
// while a progress ring fills, so a single wrong tap cannot start an SOS.

import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export const HOLD_TO_START_MS = 1500;

interface PressHoldButtonProps {
  variant: "alarm" | "silent";
  title: string;
  wordmark: string;
  subtitle: string;
  accessibilityLabel: string;
  reducedMotion?: boolean;
  disabled?: boolean;
  size?: number;
  onComplete: () => void;
}

export function PressHoldButton({
  variant,
  title,
  wordmark,
  subtitle,
  accessibilityLabel,
  reducedMotion = false,
  disabled = false,
  size = 236,
  onComplete,
}: PressHoldButtonProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const colors = theme.colors;

  const [progress] = useState(() => new Animated.Value(0));
  const pressedRef = useRef(false);
  const completedRef = useRef(false);

  const isAlarm = variant === "alarm";
  const accent = isAlarm ? colors.alarm : colors.silent;
  const fill = isAlarm ? colors.alarm : colors.calmBg;
  const border = isAlarm ? "rgba(255,255,255,0.4)" : colors.calmBorder;
  const textColor = isAlarm ? colors.onAccent : colors.calmText;
  const subColor = isAlarm ? colors.onAccentMuted : colors.muted;

  const strokeWidth = 9;
  const radiusValue = (size - strokeWidth) / 2 - 6;
  const circumference = 2 * Math.PI * radiusValue;
  const offset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
  });
  const buttonRadius = (size - strokeWidth * 2 - 18) / 2;

  const trigger = (): void => {
    if (disabled || completedRef.current) return;
    completedRef.current = true;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    onComplete();
  };

  const handlePressIn = (): void => {
    if (disabled || completedRef.current) return;
    pressedRef.current = true;
    progress.stopAnimation();
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_TO_START_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && pressedRef.current && !completedRef.current) {
        trigger();
      }
    });
  };

  const cancelHold = (): void => {
    pressedRef.current = false;
    if (completedRef.current) return;
    progress.stopAnimation();
    if (reducedMotion) {
      progress.setValue(0);
      return;
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  };

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <View
        style={[
          styles.halo,
          {
            width: size + 26,
            height: size + 26,
            borderRadius: (size + 26) / 2,
            backgroundColor: isAlarm ? colors.alarmGlow : colors.silentGlow,
          },
        ]}
        pointerEvents="none"
      />
      <Pressable
        onPressIn={handlePressIn}
        onPressOut={cancelHold}
        onPress={() => undefined}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === "activate") trigger();
        }}
        accessibilityActions={[{ name: "activate", label: `Start ${title}` }]}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel} Press and hold for 1.5 seconds.`}
        accessibilityHint="Hold your finger on the button until the progress ring fills."
        accessibilityState={{ disabled }}
        disabled={disabled}
        style={[styles.pressArea, { width: size, height: size, borderRadius: size / 2 }]}
      >
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={isAlarm ? "rgba(255,255,255,0.28)" : colors.hairline}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radiusValue}
            stroke={isAlarm ? "#ffffff" : accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View
          style={[
            styles.circle,
            {
              width: size - strokeWidth * 2 - 22,
              height: size - strokeWidth * 2 - 22,
              borderRadius: buttonRadius,
              backgroundColor: fill,
              borderColor: border,
              opacity: disabled ? 0.55 : 1,
            },
          ]}
        >
          <Text
            style={[styles.wordmark, { color: textColor, fontSize: theme.font(isAlarm ? 42 : 36) }]}
            maxFontSizeMultiplier={1.15}
          >
            {wordmark}
          </Text>
          <Text
            style={[styles.title, { color: textColor }]}
            maxFontSizeMultiplier={1.25}
          >
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: subColor }]}>{subtitle}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      alignItems: "center",
      justifyContent: "center",
    },
    halo: {
      position: "absolute",
    },
    pressArea: {
      alignItems: "center",
      justifyContent: "center",
    },
    circle: {
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      paddingHorizontal: spacing.lg,
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
      elevation: 8,
    },
    wordmark: {
      fontWeight: "900",
      letterSpacing: 1.5,
      textAlign: "center",
    },
    title: {
      fontSize: theme.font(15),
      fontWeight: "900",
      textAlign: "center",
      marginTop: 2,
    },
    subtitle: {
      fontSize: theme.font(12),
      fontWeight: "700",
      textAlign: "center",
      marginTop: 4,
      lineHeight: theme.font(16),
    },
  });
