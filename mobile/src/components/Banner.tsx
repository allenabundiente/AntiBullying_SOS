// Persistent label that must stay visible on every screen.

import { StyleSheet, Text, View } from "react-native";

import { colors, spacing } from "../theme";

export function Banner() {
  return (
    <View style={styles.banner} accessibilityRole="text" accessibilityLabel="Non-Emergency Demo Software">
      <Text style={styles.text} maxFontSizeMultiplier={1.3}>
        NON-EMERGENCY DEMO SOFTWARE
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.bannerBg,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "#f59e0b",
  },
  text: {
    color: colors.bannerText,
    fontWeight: "800",
    fontSize: 12,
    letterSpacing: 0.8,
    textAlign: "center",
  },
});
