// Masked numeric PIN input (4-8 digits).

import { StyleSheet, TextInput, type StyleProp, type TextStyle } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";

interface PinFieldProps {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  style?: StyleProp<TextStyle>;
  editable?: boolean;
  onSubmitEditing?: () => void;
}

export function PinField({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  style,
  editable = true,
  onSubmitEditing,
}: PinFieldProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <TextInput
      value={value}
      onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, "").slice(0, 8))}
      placeholder={placeholder}
      placeholderTextColor={theme.colors.faint}
      secureTextEntry
      keyboardType="number-pad"
      maxLength={8}
      editable={editable}
      autoComplete="off"
      autoCorrect={false}
      accessibilityLabel={accessibilityLabel}
      onSubmitEditing={onSubmitEditing}
      returnKeyType="done"
      style={[styles.input, style]}
    />
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    input: {
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: radius.md,
      backgroundColor: theme.colors.inputBg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: theme.font(20),
      letterSpacing: 4,
      color: theme.colors.text,
      minHeight: 52,
    },
  });
