// Shared loading, empty, error, and offline states.

import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";
import { BigButton } from "./BigButton";
import { GlassCard } from "./Glass";

export type StatusKind = "loading" | "empty" | "error" | "offline";

interface StatusViewProps {
  kind: StatusKind;
  title?: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
}

const DEFAULT_TITLES: Record<StatusKind, string> = {
  loading: "Loading...",
  empty: "Nothing here yet",
  error: "Something went wrong",
  offline: "Connection lost",
};

export function StatusView({ kind, title, message, actionLabel, onAction, compact = false }: StatusViewProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const isError = kind === "error" || kind === "offline";
  const dotColor =
    kind === "offline" ? theme.colors.errorText : kind === "error" ? theme.colors.alarm : theme.colors.success;

  return (
    <GlassCard strong style={compact ? styles.compact : styles.wrap} accessibilityLabel={title ?? DEFAULT_TITLES[kind]}>
      {kind === "loading" ? (
        <ActivityIndicator size="large" color={theme.colors.muted} />
      ) : (
        <View style={[styles.dot, { backgroundColor: isError ? dotColor : theme.colors.faint }]} />
      )}
      <Text style={[styles.title, isError ? styles.titleError : null]}>{title ?? DEFAULT_TITLES[kind]}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <BigButton
          compact
          variant={isError ? "neutral" : "outline"}
          label={actionLabel}
          onPress={onAction}
          style={styles.action}
        />
      ) : null}
    </GlassCard>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      alignItems: "center",
      marginBottom: spacing.md,
    },
    compact: {
      alignItems: "center",
      padding: spacing.md,
      marginBottom: spacing.sm,
    },
    dot: {
      width: 12,
      height: 12,
      borderRadius: 6,
    },
    title: {
      fontSize: theme.font(16),
      fontWeight: "800",
      color: theme.colors.text,
      marginTop: spacing.sm,
      textAlign: "center",
    },
    titleError: {
      color: theme.colors.errorText,
    },
    message: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
      marginTop: spacing.xs,
      textAlign: "center",
    },
    action: {
      marginTop: spacing.md,
      alignSelf: "stretch",
    },
  });
