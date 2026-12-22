// Collapsible settings group: tap the header to show or hide its content.

import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { motion, radius, spacing, type Theme } from "../theme";
import { GlassCard } from "./Glass";

interface CollapsibleProps {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  reducedMotion?: boolean;
  children: ReactNode;
}

export function Collapsible({ title, summary, defaultOpen = false, reducedMotion = false, children }: CollapsibleProps) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(defaultOpen);
  const [progress] = useState(() => new Animated.Value(defaultOpen ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: open ? 1 : 0,
      duration: motion(reducedMotion, 180),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open, progress, reducedMotion]);

  const chevronRotate = progress.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] });
  const contentOpacity = progress;

  return (
    <GlassCard padded={false} style={styles.card}>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title} section. ${open ? "Expanded" : "Collapsed"}.`}
        accessibilityHint={summary}
        style={({ pressed }) => [styles.header, pressed ? styles.pressed : null]}
      >
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {summary ? <Text style={styles.summary}>{summary}</Text> : null}
        </View>
        <Animated.Text
          style={[styles.chevron, { transform: [{ rotate: chevronRotate }] }]}
          accessibilityElementsHidden
        >
          ›
        </Animated.Text>
      </Pressable>
      {open ? (
        <Animated.View style={[styles.content, { opacity: contentOpacity }]}>{children}</Animated.View>
      ) : null}
    </GlassCard>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: {
      marginBottom: spacing.md,
      borderRadius: radius.lg,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 56,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.sm,
    },
    headerText: {
      flex: 1,
    },
    title: {
      fontSize: theme.font(17),
      fontWeight: "800",
      color: theme.colors.text,
    },
    summary: {
      fontSize: theme.font(12),
      color: theme.colors.muted,
      marginTop: 2,
      lineHeight: theme.font(16),
    },
    chevron: {
      fontSize: theme.font(24),
      fontWeight: "700",
      color: theme.colors.muted,
      lineHeight: theme.font(26),
    },
    content: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.hairline,
      paddingTop: spacing.sm,
    },
    pressed: {
      opacity: 0.72,
    },
  });
