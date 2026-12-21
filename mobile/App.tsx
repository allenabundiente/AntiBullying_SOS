// Anti-Bullying SOS - Non-Emergency Demo Software (student prototype, Philippines).

import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, SafeAreaView, StatusBar, StyleSheet, Text, View } from "react-native";

import { Banner } from "./src/components/Banner";
import { CancelWindow } from "./src/components/CancelWindow";
import { useSettings } from "./src/hooks/useSettings";
import { useSOS, type ResolveResult } from "./src/hooks/useSOS";
import { ActiveScreen } from "./src/screens/ActiveScreen";
import { ChatScreen } from "./src/screens/ChatScreen";
import { ContactsScreen } from "./src/screens/ContactsScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SetupScreen } from "./src/screens/SetupScreen";
import { ThemeProvider, useTheme, useThemedStyles } from "./src/ThemeContext";
import { spacing, type Theme } from "./src/theme";
import type { SosMode, UserSettings } from "./src/types";

type PlainScreen = "home" | "settings" | "chat" | "contacts";

/** Seconds the student has to cancel before the SOS starts. */
const CANCEL_WINDOW_SECONDS = 3;

interface PendingStart {
  mode: SosMode;
  isDrill: boolean;
  secondsLeft: number;
}

function AppShell() {
  const { settings, loading, save } = useSettings();
  const sos = useSOS(settings);
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [screen, setScreen] = useState<PlainScreen>("home");
  const [pendingStart, setPendingStart] = useState<PendingStart | null>(null);

  // Keep the latest start function in a ref so the countdown timer is not reset
  // by unrelated re-renders.
  const startRef = useRef(sos.start);
  useEffect(() => {
    startRef.current = sos.start;
  }, [sos.start]);

  useEffect(() => {
    if (!pendingStart) return;
    if (pendingStart.secondsLeft <= 0) {
      const { mode, isDrill } = pendingStart;
      setPendingStart(null);
      void startRef.current(mode, isDrill);
      return;
    }
    const timer = setTimeout(() => {
      setPendingStart((current) =>
        current ? { ...current, secondsLeft: Math.max(0, current.secondsLeft - 1) } : null
      );
    }, 1000);
    return () => clearTimeout(timer);
  }, [pendingStart]);

  const handleStart = (mode: SosMode, isDrill: boolean): void => {
    if (sos.phase !== "idle") return;
    setScreen("home");
    setPendingStart({ mode, isDrill, secondsLeft: CANCEL_WINDOW_SECONDS });
  };

  const saveAndGoHome = async (next: UserSettings): Promise<void> => {
    await save(next);
    setScreen("home");
  };

  let content: React.ReactNode;
  if (loading) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.colors.muted} />
        <Text style={styles.centerText}>Loading...</Text>
      </View>
    );
  } else if (!settings) {
    content = <SetupScreen onSave={saveAndGoHome} />;
  } else if (pendingStart) {
    content = (
      <CancelWindow
        mode={pendingStart.mode}
        isDrill={pendingStart.isDrill}
        secondsLeft={pendingStart.secondsLeft}
        onCancel={() => setPendingStart(null)}
      />
    );
  } else if (sos.phase === "starting") {
    content = (
      <View style={styles.center} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={theme.colors.silent} />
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
  } else if (screen === "chat") {
    content = (
      <ChatScreen
        settings={settings}
        onClose={() => setScreen("home")}
        onOpenContacts={() => setScreen("contacts")}
      />
    );
  } else if (screen === "contacts") {
    content = <ContactsScreen settings={settings} onClose={() => setScreen("home")} />;
  } else {
    content = (
      <HomeScreen
        settings={settings}
        notice={sos.notice}
        starting={sos.phase !== "idle"}
        onStart={handleStart}
        onOpenSettings={() => setScreen("settings")}
        onOpenChat={() => setScreen("chat")}
        onOpenContacts={() => setScreen("contacts")}
        onDismissNotice={sos.dismissNotice}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} />
      <Banner />
      <View style={styles.body}>{content}</View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.colors.bannerBg,
      paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0,
    },
    body: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: spacing.xl,
      backgroundColor: theme.colors.background,
    },
    centerTitle: {
      fontSize: theme.font(20),
      fontWeight: "800",
      color: theme.colors.text,
      marginTop: spacing.md,
    },
    centerText: {
      fontSize: theme.font(15),
      color: theme.colors.muted,
      marginTop: spacing.sm,
      textAlign: "center",
      lineHeight: theme.font(21),
    },
  });
