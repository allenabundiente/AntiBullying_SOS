// Student safety chat: asks the server-side SOS Buddy chatbot (optional Gemini
// free tier, or the built-in guide) and can show nearby police stations.

import { useRef, useState, type ComponentRef } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { ApiError, askChat } from "../api";
import { BigButton } from "../components/BigButton";
import { PageHeader } from "../components/PageHeader";
import { getQuickPoint } from "../location";
import { useTheme, useThemedStyles } from "../ThemeContext";
import { radius, spacing, type Theme } from "../theme";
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

export function ChatScreen({ settings, onClose, onOpenContacts }: ChatScreenProps) {
  const { theme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const send = async (raw?: string): Promise<void> => {
    const text = (raw ?? input).trim();
    if (!text || sending) return;
    if (text.length > 500) {
      setError("Keep your question under 500 characters.");
      return;
    }
    setError(null);
    setInput("");
    setSending(true);
    const userMessage: ChatMessage = { id: nextId.current++, role: "user", text };
    setMessages((previous) => [...previous.slice(-11), userMessage]);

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
          ? caught.message
          : "Could not reach the help chat. Check your connection.";
      setError(message);
      setMessages((previous) => [
        ...previous,
        {
          id: nextId.current++,
          role: "assistant",
          text: "I cannot answer right now. If this is an emergency, call 911 or use the Call/SMS buttons below.",
          mode: "guide",
          emergency: true,
        },
      ]);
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

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
    >
      <PageHeader
        title="Ask for help"
        subtitle="SOS Buddy - school safety helper"
        onBack={onClose}
        backLabel="Home"
      />

      <View style={styles.noticeCard}>
        <Text style={styles.noticeTitle}>Not an emergency service</Text>
        <Text style={styles.noticeText}>
          If you are in danger now, call 911 or use the SOS buttons on the home screen. This chat can
          be wrong. It gives general guidance only, not medical or legal advice.
        </Text>
        <Text style={styles.privacyText}>
          Do not type your full name, ID number, school, or private details. AI chat may be read by the
          chat provider. Messages are not saved in the app database.
        </Text>
      </View>

      {messages.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Try a question</Text>
          <View style={styles.chips}>
            {SUGGESTED_QUESTIONS.map((question) => (
              <Pressable
                key={question}
                onPress={() => {
                  void send(question);
                }}
                disabled={sending}
                accessibilityRole="button"
                accessibilityLabel={`Ask: ${question}`}
                style={({ pressed }) => [styles.chip, pressed ? styles.pressed : null]}
              >
                <Text style={styles.chipText}>{question}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.help}>
            You can also ask about being followed, feeling unsafe, or finding a nearby police station.
          </Text>
        </View>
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

      {sending ? <Text style={styles.sending}>SOS Buddy is thinking...</Text> : null}
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="assertive">
          {error}
        </Text>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Your question</Text>
        <TextInput
          value={input}
          onChangeText={(text) => {
            setInput(text);
            if (error) setError(null);
          }}
          placeholder="e.g. I feel unsafe walking home. What should I do?"
          placeholderTextColor={theme.colors.faint}
          maxLength={500}
          multiline
          editable={!sending}
          accessibilityLabel="Type your safety question"
          style={styles.input}
        />
        <BigButton
          compact
          label={sending ? "Sending..." : "Send question"}
          accessibilityLabel="Send your question to SOS Buddy"
          onPress={() => {
            void send();
          }}
          disabled={sending || input.trim().length === 0}
          style={styles.sendButton}
        />
      </View>

      <Text style={styles.disclaimer}>
        Non-Emergency Demo Software. SOS Buddy gives general guidance only. For danger now, call 911
        or use the buttons below.
      </Text>

      <BigButton
        compact
        variant="outline"
        label="Call or text for help"
        sublabel="Opens hotline and saved contact buttons"
        accessibilityLabel="Open Call and Text shortcuts"
        onPress={onOpenContacts}
        disabled={sending}
      />
    </ScrollView>
  );
}

const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: {
      padding: spacing.lg,
      paddingBottom: spacing.xl * 2,
    },
    pressed: {
      opacity: 0.75,
    },
    noticeCard: {
      backgroundColor: theme.colors.warningBg,
      borderWidth: 1,
      borderColor: theme.colors.warningBorder,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
    },
    noticeTitle: {
      fontWeight: "800",
      color: theme.colors.warningText,
      marginBottom: 2,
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
    card: {
      backgroundColor: theme.colors.card,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      padding: spacing.lg,
      marginBottom: spacing.md,
    },
    sectionTitle: {
      fontSize: theme.font(16),
      fontWeight: "800",
      color: theme.colors.text,
      marginBottom: spacing.sm,
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    chip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1.5,
      borderColor: theme.colors.silent,
      backgroundColor: theme.colors.warningBg,
    },
    chipText: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.warningText,
    },
    help: {
      fontSize: theme.font(13),
      color: theme.colors.muted,
      lineHeight: theme.font(18),
      marginTop: spacing.md,
    },
    bubble: {
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.md,
      maxWidth: "100%",
    },
    userBubble: {
      backgroundColor: theme.colors.neutral,
      alignSelf: "flex-end",
    },
    assistantBubble: {
      backgroundColor: theme.colors.card,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignSelf: "stretch",
    },
    emergencyBubble: {
      backgroundColor: theme.colors.errorBg,
      borderColor: theme.colors.errorBorder,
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
      borderColor: theme.colors.border,
      borderRadius: radius.sm,
      padding: spacing.md,
      backgroundColor: theme.colors.background,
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
    sending: {
      fontSize: theme.font(14),
      color: theme.colors.muted,
      fontStyle: "italic",
      marginBottom: spacing.sm,
    },
    error: {
      fontSize: theme.font(14),
      fontWeight: "700",
      color: theme.colors.errorText,
      marginBottom: spacing.sm,
    },
    input: {
      borderWidth: 1.5,
      borderColor: theme.colors.border,
      borderRadius: radius.md,
      backgroundColor: theme.colors.card,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      fontSize: theme.font(16),
      color: theme.colors.text,
      minHeight: 76,
      textAlignVertical: "top",
    },
    sendButton: {
      marginTop: spacing.md,
    },
    disclaimer: {
      fontSize: theme.font(12),
      color: theme.colors.faint,
      textAlign: "center",
      lineHeight: theme.font(17),
      marginBottom: spacing.sm,
    },
  });
