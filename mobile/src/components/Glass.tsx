// Frosted glass building blocks: gradient background, glass card, and a
// centered screen wrapper for phone, tablet, and desktop.

import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import {
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { CONTENT_MAX_WIDTH, radius, spacing, type Theme } from "../theme";

const IS_WEB = Platform.OS === "web";

const WEB_BLUR_STYLE =
  IS_WEB
    ? ({
        backdropFilter: "blur(18px) saturate(140%)",
        WebkitBackdropFilter: "blur(18px) saturate(140%)",
      } as unknown as ViewStyle)
    : null;

/** Subtle gradient with two soft color glows. Sits behind every screen. */
export function GlassBackground() {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={theme.colors.gradient}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.glow, styles.glowTop, { backgroundColor: theme.colors.glowA }]} />
      <View style={[styles.glow, styles.glowBottom, { backgroundColor: theme.colors.glowB }]} />
    </View>
  );
}

interface GlassCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Slightly more opaque surface for small text or critical content. */
  strong?: boolean;
  padded?: boolean;
  accessibilityLabel?: string;
}

/** Translucent blurred card with a thin light border and soft shadow. */
export function GlassCard({ children, style, strong = false, padded = true, accessibilityLabel }: GlassCardProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const surface = [
    styles.card,
    padded ? styles.cardPadded : null,
    {
      backgroundColor: strong ? theme.colors.glassStrong : theme.colors.glass,
      borderColor: theme.colors.glassBorder,
      shadowColor: theme.colors.shadow,
    },
    style,
  ];

  if (IS_WEB) {
    return (
      <View style={[surface, WEB_BLUR_STYLE]} accessibilityLabel={accessibilityLabel}>
        {children}
      </View>
    );
  }

  return (
    <View style={surface} accessibilityLabel={accessibilityLabel}>
      <BlurView
        tint={theme.isDark ? "dark" : "light"}
        intensity={26}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Screen wrapper: gradient background, safe centered content, max 720px. */
export function Screen({ children, scroll = true, style, contentStyle }: ScreenProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={[styles.screen, style]}>
      <GlassBackground />
      {scroll ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, contentStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fillContent, contentStyle]}>{children}</View>
      )}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors.background,
      overflow: "hidden",
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      width: "100%",
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
      paddingBottom: spacing.xxl * 2 + 56,
    },
    fillContent: {
      flex: 1,
      width: "100%",
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    glow: {
      position: "absolute",
      width: 320,
      height: 320,
      borderRadius: 160,
    },
    glowTop: {
      top: -120,
      right: -90,
    },
    glowBottom: {
      bottom: -130,
      left: -100,
    },
    card: {
      borderRadius: radius.lg,
      borderWidth: 1,
      shadowOpacity: 1,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
      elevation: 4,
    },
    cardPadded: {
      padding: spacing.lg,
    },
  });
