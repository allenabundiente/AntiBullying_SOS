// Floating pop-up navigation pill at bottom center. It looks like a phone
// camera cutout and morphs into a short glass menu when tapped.

import { useEffect, useState } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { motion, radius, spacing, type Theme } from "../theme";
import { GlassCard } from "./Glass";

export interface NavItem {
  key: string;
  label: string;
  hint: string;
  onPress: () => void;
  tone?: "danger";
}

interface FloatingNavProps {
  expanded: boolean;
  hidden?: boolean;
  reducedMotion?: boolean;
  items: NavItem[];
  onToggle: () => void;
  onClose: () => void;
}

export function FloatingNav({
  expanded,
  hidden = false,
  reducedMotion = false,
  items,
  onToggle,
  onClose,
}: FloatingNavProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: motion(reducedMotion, 190),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [expanded, progress, reducedMotion]);

  if (hidden) return null;

  const menuOpacity = progress;
  const menuTranslate = progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const menuScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });
  const menuPointer = expanded ? "auto" : "none";

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {expanded ? (
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.scrim }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close menu"
        />
      ) : null}

      <View style={styles.dock} pointerEvents="box-none">
        <Animated.View
          pointerEvents={menuPointer}
          style={[
            styles.menuWrap,
            { opacity: menuOpacity, transform: [{ translateY: menuTranslate }, { scale: menuScale }] },
          ]}
        >
          <GlassCard strong style={styles.menu}>
            {items.map((item, index) => (
              <Pressable
                key={item.key}
                onPress={() => {
                  onClose();
                  item.onPress();
                }}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityHint={item.hint}
                style={({ pressed }) => [
                  styles.menuItem,
                  index < items.length - 1 ? styles.menuDivider : null,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Text style={[styles.menuLabel, item.tone === "danger" ? styles.menuLabelDanger : null]}>
                  {item.label}
                </Text>
                <Text style={styles.menuHint}>{item.hint}</Text>
              </Pressable>
            ))}
          </GlassCard>
        </Animated.View>

        <Pressable
          onPress={onToggle}
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Close menu" : "Open menu"}
          accessibilityHint="Opens Call and Text, SOS Buddy, Settings, and Log out."
          accessibilityState={{ expanded }}
          testID="floating-nav-toggle"
          style={({ pressed }) => [styles.pillHit, pressed ? styles.pressed : null]}
        >
          <View
            style={[
              styles.pill,
              { backgroundColor: theme.colors.navPill, borderColor: theme.colors.glassBorder },
            ]}
          >
            <View style={styles.cutout}>
              <View style={styles.lens} />
            </View>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    dock: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      paddingBottom: Platform.OS === "android" ? 22 : 16,
      paddingHorizontal: spacing.lg,
    },
    menuWrap: {
      width: "100%",
      maxWidth: 340,
      marginBottom: spacing.md,
    },
    menu: {
      padding: spacing.xs,
      borderRadius: radius.xl,
    },
    menuItem: {
      minHeight: 52,
      justifyContent: "center",
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.lg,
    },
    menuDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors.hairline,
    },
    menuLabel: {
      fontSize: theme.font(15),
      fontWeight: "800",
      color: theme.colors.text,
    },
    menuLabelDanger: {
      color: theme.colors.errorText,
    },
    menuHint: {
      fontSize: theme.font(12),
      color: theme.colors.muted,
      marginTop: 1,
    },
    pillHit: {
      minWidth: 96,
      minHeight: 48,
      alignItems: "center",
      justifyContent: "center",
    },
    pill: {
      width: 88,
      height: 34,
      borderRadius: radius.pill,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 6 },
      elevation: 6,
    },
    cutout: {
      width: 46,
      height: 14,
      borderRadius: radius.pill,
      backgroundColor: "rgba(2,6,15,0.86)",
      alignItems: "center",
      justifyContent: "center",
    },
    lens: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: "rgba(148,197,255,0.75)",
    },
    pressed: {
      opacity: 0.75,
    },
  });
