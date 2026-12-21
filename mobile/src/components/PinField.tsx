// Masked numeric PIN input (4-8 digits).

import { StyleSheet, TextInput, type StyleProp, type TextStyle } from "react-native";

import { colors, spacing } from "../theme";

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
  return (
    <TextInput
      value={value}
      onChangeText={(text) => onChangeText(text.replace(/[^0-9]/g, "").slice(0, 8))}
      placeholder={placeholder}
      placeholderTextColor={colors.faint}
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

const styles = StyleSheet.create({
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 20,
    letterSpacing: 4,
    color: colors.text,
    minHeight: 52,
  },
});
