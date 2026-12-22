// Appearance settings: theme (light/dark/system), text size, and colorblind
// safe color palettes. Changes apply at once and are saved on this phone.

import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme, useThemedStyles } from "../ThemeContext";
import {
  buildTheme,
  radius,
  spacing,
  type Appearance,
  type ColorPalette,
  type TextSize,
  type Theme,
  type ThemeMode,
} from "../theme";

const MODE_OPTIONS: { value: ThemeMode; label: string; description: string }[] = [
  { value: "light", label: "Light", description: "Bright background with dark text." },
  { value: "dark", label: "Dark", description: "Dark background with light text." },
  { value: "system", label: "Match phone", description: "Follows your phone’s light or dark setting." },
];

const TEXT_OPTIONS: { value: TextSize; label: string; description: string }[] = [
  { value: "normal", label: "Normal", description: "Standard text size." },
  { value: "large", label: "Large", description: "Comfortable text for smaller screens." },
  { value: "xlarge", label: "Extra large", description: "Largest text for easier reading." },
];

const PALETTE_OPTIONS: { value: ColorPalette; label: string; description: string }[] = [
  {
    value: "standard",
    label: "Standard",
    description: "Amber for Silent SOS, red for Loud Alarm.",
  },
  {
    value: "redGreen",
    label: "Red-green safe",
    description: "Blue for Silent SOS, orange for Loud Alarm. Easy to tell apart with red-green color blindness.",
  },
  {
    value: "blueYellow",
    label: "Blue-yellow safe",
    description: "Purple for Silent SOS, rose for Loud Alarm. Easy to tell apart with blue-yellow color blindness.",
  },
];

interface OptionRowProps {
  selected: boolean;
  label: string;
  description: string;
  onPress: () => void;
  swatches?: [string, string];
}

function OptionRow({ selected, label, description, onPress, swatches }: OptionRowProps) {
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      accessibilityLabel={`${label}. ${description}`}
      style={({ pressed }) => [
        styles.option,
        selected ? styles.optionSelected : null,
        pressed ? { opacity: 0.78 } : null,
      ]}
    >
      <View style={[styles.radio, selected ? styles.radioSelected : null]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
      <View style={styles.optionText}>
        <View style={styles.optionTitleRow}>
          <Text style={styles.optionLabel}>{label}</Text>
          {swatches ? (
            <View style={styles.swatches}>
              <View style={[styles.swatch, { backgroundColor: swatches[0] }]} />
              <View style={[styles.swatch, { backgroundColor: swatches[1] }]} />
            </View>
          ) : null}
        </View>
        <Text style={styles.optionDescription}>{description}</Text>
      </View>
    </Pressable>
  );
}

export function AppearanceControls({ hideHeading = false }: { hideHeading?: boolean } = {}) {
  const { appearance, theme, setAppearance } = useTheme();
  const styles = useThemedStyles(createStyles);

  const update = (patch: Partial<Appearance>): void => {
    setAppearance({ ...appearance, ...patch });
  };

  return (
    <View style={styles.wrap}>
      {!hideHeading ? (
        <Text style={styles.heading} accessibilityRole="header">
          Appearance
        </Text>
      ) : null}
      <Text style={styles.help}>Changes apply at once. They are saved on this phone only.</Text>

      <Text style={styles.groupTitle}>Theme</Text>
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Theme">
        {MODE_OPTIONS.map((option) => (
          <OptionRow
            key={option.value}
            selected={appearance.mode === option.value}
            label={option.label}
            description={option.description}
            onPress={() => update({ mode: option.value })}
          />
        ))}
      </View>

      <Text style={styles.groupTitle}>Text size</Text>
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Text size">
        {TEXT_OPTIONS.map((option) => (
          <OptionRow
            key={option.value}
            selected={appearance.textSize === option.value}
            label={option.label}
            description={option.description}
            onPress={() => update({ textSize: option.value })}
          />
        ))}
      </View>
      <View style={styles.previewBox}>
        <Text style={styles.previewLabel}>Preview</Text>
        <Text style={styles.previewText}>Silent SOS sends your live location quietly.</Text>
      </View>

      <Text style={styles.groupTitle}>Colors</Text>
      <View style={styles.group} accessibilityRole="radiogroup" accessibilityLabel="Color palette">
        {PALETTE_OPTIONS.map((option) => {
          const candidate = buildTheme({ ...appearance, palette: option.value }, theme.isDark);
          return (
            <OptionRow
              key={option.value}
              selected={appearance.palette === option.value}
              label={option.label}
              description={option.description}
              onPress={() => update({ palette: option.value })}
              swatches={[candidate.colors.silent, candidate.colors.alarm]}
            />
          );
        })}
      </View>
      <Text style={styles.note}>
        The SOS buttons also use different words, so color is never the only signal.
      </Text>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    wrap: {
      marginBottom: spacing.sm,
    },
    heading: {
      fontSize: theme.font(20),
      fontWeight: "900",
      color: theme.colors.text,
    },
    help: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
      marginTop: 2,
      marginBottom: spacing.sm,
    },
    groupTitle: {
      fontSize: theme.font(13),
      fontWeight: "800",
      color: theme.colors.muted,
      textTransform: "uppercase",
      letterSpacing: 0.7,
      marginTop: spacing.md,
      marginBottom: spacing.xs,
    },
    group: {
      gap: spacing.sm,
    },
    option: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.inputBg,
    },
    optionSelected: {
      borderWidth: 2,
      borderColor: theme.colors.text,
      backgroundColor: theme.colors.glassStrong,
    },
    radio: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: theme.colors.faint,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 1,
      backgroundColor: theme.colors.card,
    },
    radioSelected: {
      borderColor: theme.colors.text,
    },
    radioDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: theme.colors.text,
    },
    optionText: {
      flex: 1,
    },
    optionTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    optionLabel: {
      fontSize: theme.font(15),
      fontWeight: "800",
      color: theme.colors.text,
    },
    optionDescription: {
      fontSize: theme.font(12),
      color: theme.colors.muted,
      lineHeight: theme.font(17),
      marginTop: 2,
    },
    swatches: {
      flexDirection: "row",
      gap: 4,
    },
    swatch: {
      width: 22,
      height: 12,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: theme.colors.border,
    },
    previewBox: {
      marginTop: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.md,
      backgroundColor: theme.colors.glassStrong,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
    },
    previewLabel: {
      fontSize: theme.font(11),
      fontWeight: "800",
      letterSpacing: 0.6,
      textTransform: "uppercase",
      color: theme.colors.faint,
      marginBottom: 2,
    },
    previewText: {
      fontSize: theme.font(15),
      lineHeight: theme.font(21),
      color: theme.colors.text,
    },
    note: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      lineHeight: theme.font(17),
      marginTop: spacing.sm,
    },
  });
