// Anti-Bullying SOS - Non-Emergency Demo Software (student prototype, Philippines).

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Banner } from "./src/components/Banner";
import { CancelWindow } from "./src/components/CancelWindow";
import { ConfirmDialog } from "./src/components/ConfirmDialog";
import { FloatingNav, type NavItem } from "./src/components/FloatingNav";
import { GlassBackground } from "./src/components/Glass";
import { useKeyboardVisible } from "./src/hooks/useKeyboardVisible";
import { useReducedMotion } from "./src/hooks/useReducedMotion";
import { useSettings } from "./src/hooks/useSettings";
import { useSOS, type ResolveResult } from "./src/hooks/useSOS";
import { ActiveScreen } from "./src/screens/ActiveScreen";
import { ChatScreen } from "./src/screens/ChatScreen";
import { ContactsScreen } from "./src/screens/ContactsScreen";
import { HomeScreen } from "./src/screens/HomeScreen";
import { LoginScreen } from "./src/screens/LoginScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";
import { SetupScreen } from "./src/screens/SetupScreen";
import { clearStudentToken } from "./src/storage";
import { ThemeProvider, useTheme, useThemedStyles } from "./src/ThemeContext";
import { spacing, type Theme } from "./src/theme";
import type { SosMode, UserSettings } from "./src/types";

type PlainScreen = "home" | "settings" | "chat" | "contacts";
type AuthScreen = "login" | "setup";

/** Seconds the student has to cancel before the SOS starts. */
const CANCEL_WINDOW_SECONDS = 3;

interface PendingStart {
  mode: SosMode;
  isDrill: boolean;
  secondsLeft: number;
}

function AppShell() {
  const { settings, loading, save, clear: clearProfile } = useSettings();
  const sos = useSOS(settings);
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const [screen, setScreen] = useState<PlainScreen>("home");
  const [authScreen, setAuthScreen] = useState<AuthScreen>("login");
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState<PendingStart | null>(null);
  const [navOpen, setNavOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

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

  const navigate = useCallback((next: PlainScreen): void => {
    setNavOpen(false);
    setScreen(next);
  }, []);

  const handleStart = (mode: SosMode, isDrill: boolean): void => {
    if (sos.phase !== "idle") return;
    setNavOpen(false);
    setScreen("home");
    setPendingStart({ mode, isDrill, secondsLeft: CANCEL_WINDOW_SECONDS });
  };

  const saveAndGoHome = async (next: UserSettings): Promise<void> => {
    await save(next);
    setLoginNotice(null);
    setAuthScreen("login");
    setScreen("home");
  };

  const requestLogout = (): void => {
    setNavOpen(false);
    setLogoutConfirm(true);
  };

  const performLogout = async (): Promise<void> => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Stop location tracking and the siren before clearing the session.
      sos.stopTrackingNow();
      await clearProfile();
      await clearStudentToken();
      setPendingStart(null);
      setScreen("home");
      setAuthScreen("login");
      setLoginNotice("You are logged out.");
      setLogoutConfirm(false);
      // Keep the browser history from reopening the signed-in screens.
      if (Platform.OS === "web") {
        try {
          const historyApi = (globalThis as { history?: History }).history;
          const locationApi = (globalThis as { location?: Location }).location;
          if (historyApi && locationApi) {
            historyApi.replaceState({ screen: "login" }, "", locationApi.pathname);
          }
        } catch {
          // ignore
        }
      }
    } finally {
      setLoggingOut(false);
    }
  };

  // Android / web Back: close dialogs and menus first, then go Home. Back never
  // reopens a protected screen after log out.
  useEffect(() => {
    const onBack = (): boolean => {
      if (logoutConfirm) {
        setLogoutConfirm(false);
        return true;
      }
      if (navOpen) {
        setNavOpen(false);
        return true;
      }
      if (pendingStart) {
        setPendingStart(null);
        return true;
      }
      if (sos.phase === "active" || sos.phase === "starting") return true;
      if (!settings || authScreen === "setup") return true;
      if (screen !== "home") {
        setScreen("home");
        return true;
      }
      return false;
    };
    const subscription = BackHandler.addEventListener("hardwareBackPress", onBack);
    return () => subscription.remove();
  }, [authScreen, logoutConfirm, navOpen, pendingStart, screen, settings, sos.phase]);

  const navItems: NavItem[] = [
    { key: "contacts", label: "Call & Text", hint: "Hotlines and saved contacts", onPress: () => navigate("contacts") },
    { key: "chat", label: "SOS Buddy", hint: "Ask a safety question", onPress: () => navigate("chat") },
    { key: "settings", label: "Settings", hint: "Appearance, profile, contacts, account", onPress: () => navigate("settings") },
    { key: "logout", label: "Log out", hint: "Clear this phone and return to login", onPress: requestLogout, tone: "danger" },
  ];

  const sosActive = sos.phase !== "idle";
  const showNav = Boolean(settings) && !sosActive && authScreen !== "setup" && !pendingStart;

  let content: React.ReactNode;
  if (loading) {
    content = (
      <View style={styles.center}>
        <GlassBackground />
        <ActivityIndicator size="large" color={theme.colors.muted} />
        <Text style={styles.centerText}>Loading...</Text>
      </View>
    );
  } else if (!settings) {
    if (authScreen === "setup") {
      content = <SetupScreen onSave={saveAndGoHome} onBack={() => setAuthScreen("login")} />;
    } else {
      content = (
        <LoginScreen
          notice={loginNotice}
          onSignedIn={saveAndGoHome}
          onManualSetup={() => {
            setLoginNotice(null);
            setAuthScreen("setup");
          }}
        />
      );
    }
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
        <GlassBackground />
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
        onSave={async (next) => {
          await save(next);
        }}
        onClose={() => navigate("home")}
        onLogout={requestLogout}
      />
    );
  } else if (screen === "chat") {
    content = (
      <ChatScreen
        settings={settings}
        onClose={() => navigate("home")}
        onOpenContacts={() => navigate("contacts")}
      />
    );
  } else if (screen === "contacts") {
    content = <ContactsScreen settings={settings} onClose={() => navigate("home")} />;
  } else {
    content = (
      <HomeScreen
        settings={settings}
        notice={sos.notice}
        starting={sosActive}
        onStart={handleStart}
        onDismissNotice={sos.dismissNotice}
      />
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle={theme.isDark ? "light-content" : "dark-content"} />
      <Banner />
      <View style={styles.body}>
        {content}
        {showNav ? (
          <FloatingNav
            expanded={navOpen}
            hidden={keyboardVisible}
            reducedMotion={reducedMotion}
            items={navItems}
            onToggle={() => setNavOpen((value) => !value)}
            onClose={() => setNavOpen(false)}
          />
        ) : null}
      </View>
      <ConfirmDialog
        visible={logoutConfirm}
        reducedMotion={reducedMotion}
        title={sosActive ? "Log out during an active SOS?" : "Log out?"}
        message={
          sosActive
            ? "An SOS is active. Logging out stops location tracking and the siren. Responders will not get more updates. Call 911 if you need help."
            : "This clears your profile, PIN, and session from this phone and returns to the login screen."
        }
        confirmLabel="Log out"
        cancelLabel="Stay signed in"
        destructive
        busy={loggingOut}
        onCancel={() => setLogoutConfirm(false)}
        onConfirm={() => {
          void performLogout();
        }}
      />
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
      overflow: "hidden",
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
