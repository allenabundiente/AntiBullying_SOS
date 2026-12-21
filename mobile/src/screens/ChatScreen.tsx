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
import { HandoffSection } from "../components/HandoffSection";
import { getQuickPoint } from "../location";
import { colors, spacing } from "../theme";
import type { NearbyPlace, UserSettings } from "../types";

interface ChatScreenProps {
  settings: UserSettings;
  onClose: () => void;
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

export function ChatScreen({ settings, onClose }: ChatScreenProps) {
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
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Ask for help</Text>
          <Text style={styles.subtitle}>SOS Buddy - school safety helper</Text>
        </View>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close chat and go back home"
          hitSlop={10}
          style={({ pressed }) => [styles.backButton, pressed ? styles.pressed : null]}
        >
          <Text style={styles.backButtonText}>Back</Text>
        </Pressable>
      </View>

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
          placeholderTextColor={colors.faint}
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

      <HandoffSection settings={settings} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xl * 2,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: spacing.md,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: colors.text,
  },
  subtitle: {
    fontSize: 14,
    color: colors.muted,
    marginTop: 2,
  },
  backButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  backButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.text,
  },
  pressed: {
    opacity: 0.7,
  },
  noticeCard: {
    backgroundColor: colors.warningBg,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  noticeTitle: {
    fontWeight: "800",
    color: colors.warningText,
    marginBottom: 2,
  },
  noticeText: {
    fontSize: 13,
    color: colors.warningText,
    lineHeight: 18,
  },
  privacyText: {
    fontSize: 12,
    color: colors.warningText,
    lineHeight: 17,
    marginTop: spacing.xs,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: colors.text,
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
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.silent,
    backgroundColor: colors.warningBg,
  },
  chipText: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.warningText,
  },
  help: {
    fontSize: 13,
    color: colors.muted,
    lineHeight: 18,
    marginTop: spacing.md,
  },
  bubble: {
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.md,
    maxWidth: "100%",
  },
  userBubble: {
    backgroundColor: colors.neutral,
    alignSelf: "flex-end",
  },
  assistantBubble: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: "stretch",
  },
  emergencyBubble: {
    backgroundColor: colors.errorBg,
    borderColor: "#fca5a5",
  },
  sender: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: colors.faint,
    marginBottom: spacing.xs,
  },
  emergencyText: {
    color: colors.errorText,
  },
  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
    color: colors.text,
  },
  userText: {
    color: colors.white,
  },
  places: {
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  placesTitle: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  placeCard: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: spacing.md,
    backgroundColor: colors.background,
  },
  placeName: {
    fontSize: 15,
    fontWeight: "800",
    color: colors.text,
  },
  placeMeta: {
    fontSize: 13,
    color: colors.muted,
    marginTop: 2,
    lineHeight: 18,
  },
  placeLink: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.drill,
    marginTop: spacing.xs,
  },
  placeNote: {
    fontSize: 12,
    color: colors.faint,
    lineHeight: 17,
  },
  sending: {
    fontSize: 14,
    color: colors.muted,
    fontStyle: "italic",
    marginBottom: spacing.sm,
  },
  error: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.errorText,
    marginBottom: spacing.sm,
  },
  input: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 16,
    color: colors.text,
    minHeight: 76,
    textAlignVertical: "top",
  },
  sendButton: {
    marginTop: spacing.md,
  },
  disclaimer: {
    fontSize: 12,
    color: colors.faint,
    textAlign: "center",
    lineHeight: 17,
    marginBottom: spacing.xs,
  },
});
