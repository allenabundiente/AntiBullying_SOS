// Shared page header with an optional back button.

import { Pressable, StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
}

export function PageHeader({ title, subtitle, onBack, backLabel = "Back" }: PageHeaderProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={`${backLabel}, go back`}
          hitSlop={8}
          style={({ pressed }) => [styles.backButton, pressed ? { opacity: 0.7 } : null]}
        >
          <Text style={styles.backButtonText}>{backLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    text: {
      flex: 1,
    },
    title: {
      fontSize: theme.font(26),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: -0.3,
    },
    subtitle: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      marginTop: 3,
      lineHeight: theme.font(19),
    },
    backButton: {
      paddingHorizontal: spacing.md,
      minHeight: 44,
      justifyContent: "center",
      borderRadius: radius.sm,
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.card,
    },
    backButtonText: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.text,
    },
  });
