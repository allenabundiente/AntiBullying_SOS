// Home screen: short greeting, test drill chip, and a two-page SOS pager.
// Page 1 holds the circular Loud Alarm SOS button. Swipe to page 2 for the
// calm Silent SOS button. Both need a 1.5 second press-and-hold.

import { useRef, useState, type ComponentRef } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";

import { IS_API_URL_CONFIGURED } from "../api";
import { GlassCard, Screen } from "../components/Glass";
import { PressHoldButton } from "../components/PressHoldButton";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useKeyboardVisible } from "../hooks/useKeyboardVisible";
import { useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
import type { SosMode, UserSettings } from "../types";

interface HomeScreenProps {
  settings: UserSettings;
  notice: string | null;
  starting: boolean;
  onStart: (mode: SosMode, isDrill: boolean) => void;
  onDismissNotice: () => void;
}

export function HomeScreen({ settings, notice, starting, onStart, onDismissNotice }: HomeScreenProps) {
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const { width: windowWidth } = useWindowDimensions();
  const [drillMode, setDrillMode] = useState(false);
  const [page, setPage] = useState(0);
  const [pagerWidth, setPagerWidth] = useState(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const buttonSize = Math.max(180, Math.min(248, Math.min(windowWidth, 720) - 110));

  const onPagerLayout = (event: LayoutChangeEvent): void => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0 && next !== pagerWidth) setPagerWidth(next);
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (pagerWidth <= 0) return;
    const next = Math.round(event.nativeEvent.contentOffset.x / pagerWidth);
    const clamped = Math.max(0, Math.min(1, next));
    if (clamped !== page) setPage(clamped);
  };

  const goToPage = (index: number): void => {
    setPage(index);
    if (pagerWidth > 0) {
      scrollRef.current?.scrollTo({ x: index * pagerWidth, animated: !reducedMotion });
    }
  };

  const handleComplete = (mode: SosMode): void => {
    if (starting) return;
    onStart(mode, drillMode);
  };

  return (
    <Screen scroll={false} contentStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          Anti-Bullying SOS
        </Text>
        <Text style={styles.greeting} numberOfLines={2}>
          Hi, {settings.label}
        </Text>
      </View>

      <Pressable
        onPress={() => setDrillMode((value) => !value)}
        disabled={starting}
        accessibilityRole="switch"
        accessibilityState={{ checked: drillMode, disabled: starting }}
        accessibilityLabel="Test drill mode. No responder alert is sent."
        accessibilityHint="Practice run only. Responders and Telegram or ntfy are not notified."
        hitSlop={6}
        style={({ pressed }) => [
          styles.drillChip,
          drillMode ? styles.drillChipOn : null,
          pressed ? styles.pressed : null,
          starting ? styles.disabled : null,
        ]}
      >
        <View style={[styles.drillDot, drillMode ? styles.drillDotOn : null]} />
        <Text style={[styles.drillChipText, drillMode ? styles.drillChipTextOn : null]}>
          {drillMode ? "DRILL ON" : "Test drill"}
        </Text>
      </Pressable>
      {drillMode ? (
        <Text style={styles.drillWarning} accessibilityLiveRegion="polite">
          Practice run. No responder alert is sent.
        </Text>
      ) : null}

      {!IS_API_URL_CONFIGURED ? (
        <GlassCard strong style={styles.noticeCard}>
          <Text style={styles.noticeTitle}>Server address is not set</Text>
          <Text style={styles.noticeText}>
            Set EXPO_PUBLIC_API_URL in mobile/.env to your computer’s LAN address (for example
            http://192.168.1.20:8000), then restart Expo. Call and SMS buttons still work.
          </Text>
        </GlassCard>
      ) : null}

      {notice ? (
        <GlassCard strong style={[styles.noticeCard, styles.errorCard]} accessibilityLabel="SOS notice">
          <Text style={styles.errorText} accessibilityLiveRegion="polite">
            {notice}
          </Text>
          <Pressable
            onPress={onDismissNotice}
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            hitSlop={8}
            style={styles.dismissButton}
          >
            <Text style={styles.dismissText}>Dismiss</Text>
          </Pressable>
        </GlassCard>
      ) : null}

      <View style={styles.pagerWrap} onLayout={onPagerLayout}>
        {pagerWidth > 0 ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={32}
            keyboardShouldPersistTaps="handled"
            accessibilityLabel="SOS buttons. Swipe left or right to change mode."
          >
            <View style={[styles.page, { width: pagerWidth }]}>
              <PressHoldButton
                variant="alarm"
                wordmark="SOS"
                title={drillMode ? "Test Loud Drill" : "Loud Alarm"}
                subtitle="Hold 1.5s • Siren"
                accessibilityLabel={
                  drillMode
                    ? "Start Test Loud Alarm Drill. Practice only, no responder alert."
                    : "Start Loud Alarm and SOS. Plays the siren and shares your location."
                }
                reducedMotion={reducedMotion}
                disabled={starting}
                size={buttonSize}
                onComplete={() => handleComplete("alarm")}
              />
            </View>
            <View style={[styles.page, { width: pagerWidth }]}>
              <PressHoldButton
                variant="silent"
                wordmark="SOS"
                title={drillMode ? "Test Silent Drill" : "Silent SOS"}
                subtitle="Hold 1.5s • Quiet"
                accessibilityLabel={
                  drillMode
                    ? "Start Test Silent Drill. Practice only, no responder alert."
                    : "Start Silent SOS. Shares your location quietly."
                }
                reducedMotion={reducedMotion}
                disabled={starting}
                size={buttonSize}
                onComplete={() => handleComplete("silent")}
              />
            </View>
          </ScrollView>
        ) : null}
      </View>

      {!keyboardVisible ? (
        <View style={styles.footer}>
          <View style={styles.dots} accessibilityRole="tablist">
            {[0, 1].map((index) => (
              <Pressable
                key={index}
                onPress={() => goToPage(index)}
                accessibilityRole="button"
                accessibilityState={{ selected: page === index }}
                accessibilityLabel={
                  index === 0
                    ? "Show page 1 of 2: Loud Alarm SOS"
                    : "Show page 2 of 2: Silent SOS"
                }
                hitSlop={10}
                style={styles.dotHit}
              >
                <View style={[styles.dot, page === index ? styles.dotActive : null]} />
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint} accessibilityLiveRegion="polite">
            {page === 0 ? "Swipe for Silent SOS" : "Swipe back for Loud Alarm"}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      paddingBottom: 72,
    },
    header: {
      marginBottom: spacing.md,
    },
    title: {
      fontSize: theme.font(24),
      fontWeight: "900",
      color: theme.colors.text,
      letterSpacing: -0.3,
    },
    greeting: {
      fontSize: theme.font(15),
      color: theme.colors.muted,
      marginTop: 2,
      lineHeight: theme.font(20),
    },
    drillChip: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: spacing.sm,
      minHeight: 44,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glass,
      shadowColor: theme.colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
    drillChipOn: {
      borderWidth: 2,
      borderColor: theme.colors.drill,
      backgroundColor: theme.colors.drillBg,
    },
    drillDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      borderWidth: 2,
      borderColor: theme.colors.muted,
      backgroundColor: "transparent",
    },
    drillDotOn: {
      borderColor: theme.colors.drill,
      backgroundColor: theme.colors.drill,
    },
    drillChipText: {
      fontSize: theme.font(13),
      fontWeight: "800",
      color: theme.colors.text,
    },
    drillChipTextOn: {
      color: theme.colors.drillText,
      letterSpacing: 0.6,
    },
    drillWarning: {
      fontSize: theme.font(12),
      fontWeight: "700",
      color: theme.colors.drillText,
      marginTop: spacing.xs,
    },
    pressed: {
      opacity: 0.78,
    },
    disabled: {
      opacity: 0.5,
    },
    noticeCard: {
      marginTop: spacing.md,
    },
    noticeTitle: {
      fontSize: theme.font(14),
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: 2,
    },
    noticeText: {
      color: theme.colors.warningText,
      fontSize: theme.font(13),
      lineHeight: theme.font(18),
    },
    errorCard: {
      borderColor: theme.colors.errorBorder,
    },
    errorText: {
      color: theme.colors.errorText,
      fontSize: theme.font(14),
      lineHeight: theme.font(20),
      fontWeight: "600",
    },
    dismissButton: {
      alignSelf: "flex-start",
      marginTop: spacing.sm,
      paddingVertical: 6,
      paddingHorizontal: spacing.md,
      minHeight: 36,
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: theme.colors.inputBg,
      borderWidth: 1,
      borderColor: theme.colors.errorBorder,
    },
    dismissText: {
      color: theme.colors.errorText,
      fontWeight: "700",
      fontSize: theme.font(13),
    },
    pagerWrap: {
      flex: 1,
      minHeight: 180,
      justifyContent: "center",
      marginTop: spacing.sm,
    },
    page: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: spacing.md,
    },
    footer: {
      alignItems: "center",
      paddingTop: spacing.sm,
    },
    dots: {
      flexDirection: "row",
      alignItems: "center",
    },
    dotHit: {
      minWidth: 44,
      minHeight: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    dot: {
      width: 10,
      height: 10,
      borderRadius: radius.pill,
      backgroundColor: theme.colors.hairline,
      borderWidth: 1,
      borderColor: theme.colors.muted,
    },
    dotActive: {
      width: 26,
      backgroundColor: theme.colors.text,
      borderColor: theme.colors.text,
    },
    hint: {
      fontSize: theme.font(12),
      fontWeight: "700",
      color: theme.colors.muted,
      letterSpacing: 0.4,
      marginTop: 2,
    },
  });
