// In-app confirmation dialog that works on phone and web.

import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import { BigButton } from "./BigButton";
import { GlassCard } from "./Glass";

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  busy?: boolean;
  reducedMotion?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  destructive = false,
  busy = false,
  reducedMotion = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.scrim }]}
          onPress={busy ? undefined : onCancel}
          accessibilityRole="button"
          accessibilityLabel={`Close dialog, ${cancelLabel}`}
        />
        <GlassCard strong style={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttons}>
            <BigButton
              compact
              variant="outline"
              label={cancelLabel}
              onPress={onCancel}
              disabled={busy}
              style={styles.button}
            />
            <BigButton
              compact
              variant={destructive ? "alarm" : "neutral"}
              label={busy ? "Please wait..." : confirmLabel}
              onPress={onConfirm}
              disabled={busy}
              style={styles.button}
            />
          </View>
        </GlassCard>
      </View>
    </Modal>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
    },
    card: {
      width: "100%",
      maxWidth: 420,
      borderRadius: radius.xl,
    },
    title: {
      fontSize: theme.font(18),
      fontWeight: "900",
      color: theme.colors.text,
    },
    message: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      lineHeight: theme.font(20),
      marginTop: spacing.sm,
    },
    buttons: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
      marginTop: spacing.lg,
    },
    button: {
      flexGrow: 1,
      flexBasis: 130,
    },
  });
