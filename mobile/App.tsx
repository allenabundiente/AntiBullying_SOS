// Anti-Bullying SOS - Non-Emergency Demo Software (student prototype, Philippines).

import { useState } from "react";
import { ActivityIndicator, Platform, SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";

import { Banner } from "./src/components/Banner";
import { useSettings } from "./src/hooks/useSettings";
import { useSOS, type ResolveResult } from "./src/hooks/useSOS";
import { ActiveScreen } from "./src/screens/ActiveScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SetupScreen } from "./src/screens/SetupScreen";
import { colors, spacing } from "./src/theme";
import type { SosMode, UserSettings } from "./src/types";

type PlainScreen = "home" | "settings";

export default function App() {
  const { settings, loading, save } = useSettings();
  const sos = useSOS(settings);
  const [screen, setScreen] = useState<PlainScreen>("home");

  const handleStart = (mode: SosMode): void => {
    setScreen("home");
    void sos.start(mode);
  };

  const saveAndGoHome = async (next: UserSettings): Promise<void> => {
    await save(next);
    setScreen("home");
  };

  let content: React.ReactNode;
  if (loading) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.neutral} />
        <Text style={styles.centerText}>Loading...</Text>
      </View>
    );
  } else if (!settings) {
    content = <SetupScreen onSave={saveAndGoHome} />;
  } else if (sos.phase === "starting") {
    content = (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={colors.silent} />
        <Text style={styles.centerTitle}>Starting SOS...</Text>
        <Text style={styles.centerText}>Getting your location. Keep this screen open.</Text>
      </View>
    );
  } else if (sos.phase === "active" && sos.incident) {
    content = (
      <ActiveScreen
        incident={sos.incident}
        settings={settings}
        onResolve={(pin: string): Promise<ResolveResult> => sos.resolve(pin)}
      />
    );
  } else if (screen === "settings") {
    content = (
      <SettingsScreen
        settings={settings}
        onSave={saveAndGoHome}
        onClose={() => setScreen("home")}
      />
    );
  } else {
    content = (
      <HomeScreen
        settings={settings}
        notice={sos.notice}
        starting={sos.phase !== "idle"}
        onStart={handleStart}
        onOpenSettings={() => setScreen("settings")}
        onDismissNotice={sos.dismissNotice}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <Banner />
      <View style={styles.body}>{content}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bannerBg,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0,
  },
  body: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  centerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: colors.text,
    marginTop: spacing.md,
  },
  centerText: {
    fontSize: 15,
    color: colors.muted,
    marginTop: spacing.sm,
    textAlign: "center",
    lineHeight: 21,
  },
});
