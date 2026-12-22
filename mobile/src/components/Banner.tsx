// Persistent label that must stay visible on every screen.

import { StyleSheet, Text, View } from "react-native";

import { useThemedStyles } from "../ThemeContext";
import { spacing, type Theme } from "../theme";

export function Banner() {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.banner} accessibilityRole="text" accessibilityLabel="Non-Emergency Demo Software">
      <View style={styles.chip}>
        <Text style={styles.text} maxFontSizeMultiplier={1.3}>
          NON-EMERGENCY DEMO SOFTWARE
        </Text>
      </View>
    </View>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    banner: {
      backgroundColor: theme.colors.bannerBg,
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.bannerBorder,
      alignItems: "center",
    },
    chip: {
      alignItems: "center",
      justifyContent: "center",
    },
    text: {
      color: theme.colors.bannerText,
      fontWeight: "800",
      fontSize: theme.font(12),
      letterSpacing: 0.8,
      textAlign: "center",
    },
  });
