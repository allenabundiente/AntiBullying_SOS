// Shared glass page header with an optional back button.

import { Pressable, StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  right?: React.ReactNode;
}

export function PageHeader({ title, subtitle, onBack, backLabel = "Back", right }: PageHeaderProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={`${backLabel}, go back`}
          hitSlop={8}
          style={({ pressed }) => [styles.backButton, pressed ? { opacity: 0.72 } : null]}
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
      flexWrap: "wrap",
    },
    text: {
      flex: 1,
      minWidth: 160,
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
      minWidth: 64,
      justifyContent: "center",
      alignItems: "center",
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glass,
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    backButtonText: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.text,
    },
  });
