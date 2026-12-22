// Student safety chat (SOS Buddy): chat bubbles, quick chips, typing
// indicator, retry on failure, and a pinned input with "Call for help".

import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ApiError, askChat } from "../api";
import { BigButton } from "../components/BigButton";
import { GlassCard, Screen } from "../components/Glass";
import { PageHeader } from "../components/PageHeader";
import { useKeyboardVisible } from "../hooks/useKeyboardVisible";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { getQuickPoint } from "../location";
import { loadChatWarningSeen, markChatWarningSeen } from "../storage";
import { useTheme, useThemedStyles } from "../ThemeContext";
import { motion, radius, spacing, type Theme } from "../theme";
import type { NearbyPlace, UserSettings } from "../types";

interface ChatScreenProps {
  settings: UserSettings;
  onClose: () => void;
  onOpenContacts: () => void;
}

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  mode?: "gemini" | "guide";
  emergency?: boolean;
  nearby?: NearbyPlace[];
}

const SUGGESTED_QUESTIONS = [
  "Am I being bullied?",
  "What to do if I'm being bullied?",
  "What to do if I'm being followed?",
];

function formatDistance(meters: number): string {
  return meters < 1000 ? `${meters} m away` : `${(meters / 1000).toFixed(1)} km away`;
}

function TypingDots({ reducedMotion }: { reducedMotion: boolean }) {
  const styles = useThemedStyles(createStyles);
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.35)));

  useEffect(() => {
    if (reducedMotion) return;
    const loops = dots.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 140),
          Animated.timing(value, {
            toValue: 1,
            duration: motion(reducedMotion, 320),
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: 0.35,
            duration: motion(reducedMotion, 320),
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
        ])
      )
    );
    loops.forEach((loop) => loop.start());
    return () => loops.forEach((loop) => loop.stop());
  }, [dots, reducedMotion]);

  return (
    <View style={styles.typingRow} accessibilityLabel="SOS Buddy is typing">
      {dots.map((value, index) => (
        <Animated.View key={index} style={[styles.typingDot, { opacity: value }]} />
      ))}
    </View>
  );
}

export function ChatScreen({ settings, onClose, onOpenContacts }: ChatScreenProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const reducedMotion = useReducedMotion();
  const keyboardVisible = useKeyboardVisible();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedQuestion, setFailedQuestion] = useState<string | null>(null);
  const [warningSeen, setWarningSeen] = useState<boolean | null>(null);
  const nextId = useRef(1);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    let cancelled = false;
    loadChatWarningSeen().then((seen) => {
      if (cancelled) return;
      setWarningSeen(seen);
      if (!seen) void markChatWarningSeen();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const scrollToEnd = (): void => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: !reducedMotion }));
  };

  const send = async (raw?: string, appendUser = true): Promise<void> => {
    const text = (raw ?? input).trim();
    if (!text || sending) return;
    if (text.length > 500) {
      setError("Keep your question under 500 characters.");
      return;
    }
    setError(null);
    setFailedQuestion(null);
    if (appendUser) {
      setInput("");
      const userMessage: ChatMessage = { id: nextId.current++, role: "user", text };
      setMessages((previous) => [...previous.slice(-19), userMessage]);
    }
    setSending(true);
    scrollToEnd();

    try {
      // Best-effort location so "near me" questions can list nearby stations.
      const point = await getQuickPoint();
      const response = await askChat({
        message: text,
        ...(point ? { lat: point.lat, lng: point.lng } : {}),
      });
      setMessages((previous) => [
        ...previous,
        {
          id: nextId.current++,
          role: "assistant",
          text: response.reply,
          mode: response.mode,
          emergency: response.emergency,
          nearby: response.nearby,
        },
      ]);
    } catch (caught) {
      const message =
        caught instanceof ApiError
          ? caught.isNetworkError
            ? "Connection lost. Check your internet and try again."
            : caught.message
          : "Could not reach the help chat. Check your connection.";
      setError(message);
      setFailedQuestion(text);
    } finally {
      setSending(false);
    }
  };

  const openPlace = async (place: NearbyPlace): Promise<void> => {
    try {
      await Linking.openURL(place.osm_link);
    } catch {
      Alert.alert("Could not open the map", `Search for ${place.name} on OpenStreetMap.`);
    }
  };

  const showFullWarning = warningSeen !== true;

  return (
    <Screen scroll={false} contentStyle={styles.screenContent}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : Platform.OS === "android" ? "height" : undefined}
      >
        <View style={styles.headerWrap}>
          <PageHeader
            title="SOS Buddy"
            subtitle="School safety helper. Not an emergency service."
            onBack={onClose}
            backLabel="Home"
          />
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          onContentSizeChange={scrollToEnd}
        >
          {warningSeen === null ? null : showFullWarning ? (
            <GlassCard strong style={styles.noticeCard}>
              <Text style={styles.noticeTitle}>Not an emergency service</Text>
              <Text style={styles.noticeText}>
                If you are in danger now, call 911 or use the SOS buttons on the home screen. This chat
                can be wrong. It gives general guidance only, not medical or legal advice.
              </Text>
              <Text style={styles.privacyText}>
                Do not type your full name, ID number, school, or private details. AI chat may be read by
                the chat provider. Messages are not saved in the app database.
              </Text>
            </GlassCard>
          ) : (
            <GlassCard strong style={styles.shortNotice} padded={false}>
              <Text style={styles.shortNoticeText}>
                Not an emergency service. For danger now, call 911. Guidance only; do not type private
                details.
              </Text>
            </GlassCard>
          )}

          {messages.length === 0 && !sending ? (
            <GlassCard strong style={styles.emptyCard}>
              <Text style={styles.sectionTitle}>Ask a question</Text>
              <Text style={styles.help}>
                Tap a quick question below, or type your own. You can ask about being bullied, being
                followed, feeling unsafe, or finding a nearby police station.
              </Text>
            </GlassCard>
          ) : null}

          {messages.map((message) => (
            <View
              key={message.id}
              style={[
                styles.bubble,
                message.role === "user" ? styles.userBubble : styles.assistantBubble,
                message.emergency ? styles.emergencyBubble : null,
              ]}
              accessibilityLiveRegion={message.role === "assistant" ? "polite" : "none"}
            >
              {message.role === "assistant" ? (
                <Text style={[styles.sender, message.emergency ? styles.emergencyText : null]}>
                  {message.emergency
                    ? "URGENT - SOS BUDDY"
                    : message.mode === "gemini"
                      ? "SOS BUDDY - AI ANSWER"
                      : "SOS BUDDY - SAFETY GUIDE"}
                </Text>
              ) : null}
              <Text style={[styles.bubbleText, message.role === "user" ? styles.userText : null]}>
                {message.text}
              </Text>

              {message.nearby && message.nearby.length > 0 ? (
                <View style={styles.places}>
                  <Text style={styles.placesTitle}>Nearby help (OpenStreetMap)</Text>
                  {message.nearby.map((place, index) => (
                    <Pressable
                      key={`${place.name}-${index}`}
                      onPress={() => {
                        void openPlace(place);
                      }}
                      accessibilityRole="link"
                      accessibilityLabel={`Open ${place.name} in OpenStreetMap, ${formatDistance(place.distance_m)}`}
                      style={({ pressed }) => [styles.placeCard, pressed ? styles.pressed : null]}
                    >
                      <Text style={styles.placeName}>{place.name}</Text>
                      <Text style={styles.placeMeta}>
                        {formatDistance(place.distance_m)}
                        {place.address ? ` - ${place.address}` : ""}
                      </Text>
                      <Text style={styles.placeLink}>Open in OSM</Text>
                    </Pressable>
                  ))}
                  <Text style={styles.placeNote}>
                    Map data can be incomplete or old. If you are in danger, call 911.
                  </Text>
                </View>
              ) : null}
            </View>
          ))}

          {sending ? (
            <View style={[styles.bubble, styles.assistantBubble]} accessibilityLiveRegion="polite">
              <Text style={styles.sender}>SOS BUDDY</Text>
              <View style={styles.typingWrap}>
                <Text style={styles.typingText}>Typing</Text>
                <TypingDots reducedMotion={reducedMotion} />
              </View>
            </View>
          ) : null}

          {error || failedQuestion ? (
            <GlassCard strong style={styles.errorCard}>
              <Text style={styles.errorText} accessibilityLiveRegion="assertive">
                {error ?? "Could not reach the help chat."}
              </Text>
              <Text style={styles.errorHelp}>
                If this is an emergency, call 911 or use the Call for help button below.
              </Text>
              {failedQuestion && !sending ? (
                <BigButton
                  compact
                  variant="outline"
                  label="Retry"
                  accessibilityLabel="Retry the last question"
                  onPress={() => {
                    void send(failedQuestion, false);
                  }}
                  style={styles.retryButton}
                />
              ) : null}
            </GlassCard>
          ) : null}
        </ScrollView>

        <View style={[styles.composer, { paddingBottom: keyboardVisible ? spacing.sm : 76 }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.chips}
            accessibilityLabel="Quick questions"
          >
            {SUGGESTED_QUESTIONS.map((question) => (
              <Pressable
                key={question}
                onPress={() => {
                  void send(question);
                }}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel={`Ask: ${question}`}
                style={({ pressed }) => [styles.chip, pressed ? styles.pressed : null, sending ? styles.disabled : null]}
              >
                <Text style={styles.chipText}>{question}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={(text) => {
                setInput(text);
                if (error) setError(null);
              }}
              placeholder="Type your question..."
              placeholderTextColor={theme.colors.faint}
              maxLength={500}
              multiline
              editable={!sending}
              accessibilityLabel="Type your safety question"
              style={styles.input}
            />
            <BigButton
              compact
              label={sending ? "..." : "Send"}
              accessibilityLabel="Send your question to SOS Buddy"
              onPress={() => {
                void send();
              }}
              disabled={sending || input.trim().length === 0}
              style={styles.sendButton}
            />
          </View>

          <BigButton
            compact
            variant="outline"
            label="Call for help"
            sublabel="Hotlines and saved contacts"
            accessibilityLabel="Open Call and Text shortcuts"
            onPress={onOpenContacts}
            style={styles.callButton}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    flex: {
      flex: 1,
    },
    screenContent: {
      paddingHorizontal: 0,
      paddingTop: 0,
      paddingBottom: 0,
    },
    headerWrap: {
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    messages: {
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    pressed: {
      opacity: 0.75,
    },
    disabled: {
      opacity: 0.5,
    },
    noticeCard: {
      marginBottom: spacing.md,
    },
    noticeTitle: {
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: 2,
      fontSize: theme.font(14),
    },
    noticeText: {
      fontSize: theme.font(13),
      color: theme.colors.warningText,
      lineHeight: theme.font(18),
    },
    privacyText: {
      fontSize: theme.font(12),
      color: theme.colors.warningText,
      lineHeight: theme.font(17),
      marginTop: spacing.xs,
    },
    shortNotice: {
      marginBottom: spacing.md,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    shortNoticeText: {
      fontSize: theme.font(12),
      fontWeight: "700",
      color: theme.colors.warningText,
      lineHeight: theme.font(16),
    },
    emptyCard: {
      marginBottom: spacing.md,
    },
    sectionTitle: {
      fontSize: theme.font(16),
      fontWeight: "800",
      color: theme.colors.text,
      marginBottom: spacing.xs,
    },
    help: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
    },
    bubble: {
      borderRadius: radius.lg,
      padding: spacing.md,
      marginBottom: spacing.sm,
      maxWidth: "88%",
    },
    userBubble: {
      backgroundColor: theme.colors.neutral,
      alignSelf: "flex-end",
      borderBottomRightRadius: 6,
    },
    assistantBubble: {
      backgroundColor: theme.colors.glassStrong,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      alignSelf: "flex-start",
      borderBottomLeftRadius: 6,
    },
    emergencyBubble: {
      borderColor: theme.colors.errorBorder,
      backgroundColor: theme.colors.errorBg,
    },
    sender: {
      fontSize: theme.font(11),
      fontWeight: "800",
      letterSpacing: 0.6,
      color: theme.colors.faint,
      marginBottom: spacing.xs,
    },
    emergencyText: {
      color: theme.colors.errorText,
    },
    bubbleText: {
      fontSize: theme.font(15),
      lineHeight: theme.font(21),
      color: theme.colors.text,
    },
    userText: {
      color: theme.colors.onAccent,
    },
    typingWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
    },
    typingText: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      fontWeight: "600",
    },
    typingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      height: 18,
    },
    typingDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
      backgroundColor: theme.colors.muted,
    },
    places: {
      marginTop: spacing.md,
      gap: spacing.sm,
    },
    placesTitle: {
      fontSize: theme.font(12),
      fontWeight: "800",
      color: theme.colors.muted,
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    placeCard: {
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: radius.sm,
      padding: spacing.md,
      backgroundColor: theme.colors.inputBg,
    },
    placeName: {
      fontSize: theme.font(15),
      fontWeight: "800",
      color: theme.colors.text,
    },
    placeMeta: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      marginTop: 2,
      lineHeight: theme.font(18),
    },
    placeLink: {
      fontSize: theme.font(13),
      fontWeight: "700",
      color: theme.colors.drill,
      marginTop: spacing.xs,
    },
    placeNote: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      lineHeight: theme.font(17),
    },
    errorCard: {
      marginBottom: spacing.sm,
      borderColor: theme.colors.errorBorder,
    },
    errorText: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.errorText,
    },
    errorHelp: {
      fontSize: theme.font(12),
      color: theme.colors.errorText,
      marginTop: spacing.xs,
      lineHeight: theme.font(17),
    },
    retryButton: {
      marginTop: spacing.sm,
      alignSelf: "flex-start",
    },
    composer: {
      width: "100%",
      maxWidth: 720,
      alignSelf: "center",
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.hairline,
      backgroundColor: theme.colors.glass,
      gap: spacing.sm,
    },
    chips: {
      gap: spacing.sm,
      paddingBottom: 2,
    },
    chip: {
      paddingHorizontal: spacing.md,
      minHeight: 40,
      justifyContent: "center",
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      backgroundColor: theme.colors.glassStrong,
    },
    chipText: {
      fontSize: theme.font(13),
      fontWeight: "700",
      color: theme.colors.text,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: spacing.sm,
    },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: theme.colors.glassBorder,
      borderRadius: radius.lg,
      backgroundColor: theme.colors.inputBg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: theme.font(15),
      color: theme.colors.text,
      minHeight: 48,
      maxHeight: 110,
    },
    sendButton: {
      minWidth: 72,
    },
    callButton: {
      marginTop: 0,
    },
  });
