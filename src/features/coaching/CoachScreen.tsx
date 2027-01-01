import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { CoachingTopic, parseCoachingMessage } from "./contract";
import {
  createConversation,
  grantCoachingConsent,
  loadCoachingConsent,
  loadCoachingContext,
  loadConversations,
  loadMessages,
  requestCoachReply,
  retryCoachReply,
  revokeCoachingConsent,
  saveCoachingContext,
  saveUserMessage,
} from "./repository";
import {
  CoachingContext,
  CoachingConversation,
  CoachingMessage,
} from "./schema";
import { palette } from "../../components/ui/palette";
import { AvailabilitySettings } from "../availability/AvailabilitySettings";
import { mentionsWorkTrip } from "../availability/model";
import { TrainingPositionCard } from "./TrainingPositionCard";
import { PlanProposalReview } from "./PlanProposalReview";

const emptyContext: CoachingContext = {
  experience_and_baseline: "",
  weekly_availability: "",
  equipment_and_facility_access: "",
  training_preferences: "",
  recovery_constraints: "",
};

const topics: readonly { key: CoachingTopic; title: string }[] = [
  { key: "technique", title: "Technique & Questions" },
  { key: "workout_log", title: "Workout Log & Feedback" },
  { key: "weekly_planning", title: "Weekly Planning & Review" },
  { key: "nutrition", title: "Nutrition & Fueling" },
];

const sourceLabels: Record<string, string> = {
  athlete_profiles: "profile",
  race_goals: "race goal",
  athlete_coaching_context: "coaching context",
  training_plans: "active plan",
  planned_sessions: "planned sessions",
  completed_activities: "recorded activity",
  training_availability: "training access",
  work_trips: "work trip dates and access",
};

export function CoachScreen({
  weeklyReviewEnabled = false,
  availabilityEnabled = false,
  panel,
  closePanel,
  openPlanningReview,
}: {
  weeklyReviewEnabled?: boolean;
  availabilityEnabled?: boolean;
  panel?: "access" | "settings";
  closePanel?: () => void;
  openPlanningReview?: () => void;
}) {
  const [consented, setConsented] = useState<boolean | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [context, setContext] = useState<CoachingContext>(emptyContext);
  const [conversations, setConversations] = useState<CoachingConversation[]>(
    [],
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showTopics, setShowTopics] = useState(false);
  const [recentConversationId, setRecentConversationId] = useState<string>();
  const [selected, setSelected] = useState<CoachingConversation | null>(null);
  const [messages, setMessages] = useState<CoachingMessage[]>([]);
  const [drafts, setDrafts] = useState<Partial<Record<string, string>>>({});
  const draft = selected ? (drafts[selected.id] ?? "") : "";
  const [attempt, setAttempt] = useState(0);
  const [tripSuggestion, setTripSuggestion] = useState<CoachingMessage | null>(
    null,
  );
  const [tripMessage, setTripMessage] = useState<{
    text: string;
    messageAt: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    loadCoachingConsent()
      .then(async (consent) => {
        if (!active) return;
        setConsented(Boolean(consent));
        if (!consent) return;
        const [nextContext, nextConversations] = await Promise.all([
          loadCoachingContext(),
          loadConversations(),
        ]);
        if (!active) return;
        setContext(nextContext);
        setConversations(nextConversations);
      })
      .catch(() => {
        if (active) setError("Could not load coaching. Retry when connected.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  async function enable() {
    setSaving(true);
    setLoading(true);
    setError("");
    try {
      await grantCoachingConsent();
      setConsented(true);
      setAttempt((value) => value + 1);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not enable coaching.",
      );
      setLoading(false);
    } finally {
      setSaving(false);
    }
  }

  async function disable() {
    setSaving(true);
    setError("");
    try {
      await revokeCoachingConsent();
      setConsented(false);
      setSelected(null);
      setMessages([]);
      setTripSuggestion(null);
      setDrafts({});
      setShowSettings(false);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not turn off coaching.",
      );
    } finally {
      setSaving(false);
    }
  }

  function retryLoad() {
    setLoading(true);
    setError("");
    setAttempt((value) => value + 1);
  }

  async function start(topic: CoachingTopic) {
    setSaving(true);
    setError("");
    try {
      const conversation = await createConversation(topic);
      setConversations((current) => [conversation, ...current]);
      setSelected(conversation);
      setRecentConversationId(conversation.id);
      setMessages([]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not start coaching.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function open(conversation: CoachingConversation) {
    setSelected(conversation);
    setRecentConversationId(conversation.id);
    setMessages([]);
    setError("");
    setSaving(true);
    try {
      setMessages(await loadMessages(conversation.id));
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not load messages.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function send() {
    if (!selected) return;
    setError("");
    let content: string;
    try {
      content = parseCoachingMessage(draft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check your message.");
      return;
    }
    setSaving(true);
    try {
      const userMessage = await saveUserMessage(selected, content);
      setMessages((current) => [...current, userMessage]);
      setDrafts((current) => {
        const next = { ...current };
        delete next[selected.id];
        return next;
      });
      if (availabilityEnabled && mentionsWorkTrip(content))
        setTripSuggestion(userMessage);
      const reply = await requestCoachReply(selected.id, userMessage.id);
      setMessages((current) => [...current, reply]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not contact the coach.",
      );
      if (selected) {
        try {
          setMessages(await loadMessages(selected.id));
        } catch {
          // Keep the saved message visible if the refresh also fails.
        }
      }
    } finally {
      setSaving(false);
    }
  }

  async function retry(messageId: string) {
    if (!selected) return;
    setSaving(true);
    setError("");
    try {
      const reply = await retryCoachReply(messageId);
      setMessages((current) => [...current, reply]);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not retry the reply.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function saveContext() {
    setSaving(true);
    setError("");
    try {
      const saved = await saveCoachingContext(context);
      setContext(saved);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save context.",
      );
    } finally {
      setSaving(false);
    }
  }

  const recentConversation =
    conversations.find(({ id }) => id === recentConversationId) ??
    conversations[0];

  const coaching = (
    <>
      {loading ? <Body>Loading your coaching settings…</Body> : null}
      {!loading && consented === false ? (
        <Card title="Private coaching, with your consent">
          <Body>
            Your message and selected parts of your profile, plan, and activity
            history are sent to OpenAI to prepare each reply. Only enable this
            if you are comfortable sharing those details. Do not use this coach
            for medical advice.
          </Body>
          <Body>
            You can turn off AI coaching in Coach settings. Your saved
            conversations remain available if you enable it again.
          </Body>
          <Action
            title={saving ? "Enabling…" : "Enable AI coaching"}
            onPress={() => void enable()}
            disabled={saving}
          />
        </Card>
      ) : null}
      {!loading && consented === undefined ? (
        <Action title="Retry coaching setup" onPress={retryLoad} />
      ) : null}
      {!loading && consented === true ? (
        <>
          {!panel && !selected && (
            <>
              {recentConversation && (
                <Card title="Continue coaching">
                  <CoachRow
                    label={`Continue ${recentConversation.title} · ${recentConversation.created_at.slice(0, 10)}`}
                    onPress={() => void open(recentConversation)}
                    disabled={saving}
                  />
                </Card>
              )}
              <Card title="Coaching">
                <CoachRow
                  label={showTopics ? "Hide coaching topics" : "Choose a topic"}
                  title={showTopics ? "Hide topics" : "Choose a topic"}
                  expanded={showTopics}
                  onPress={() => setShowTopics((visible) => !visible)}
                  disabled={saving}
                />
                {showTopics ? (
                  <View style={styles.topics}>
                    {topics.map((topic) => (
                      <CoachRow
                        key={topic.key}
                        label={`Start ${topic.title}`}
                        title={topic.title}
                        onPress={() => void start(topic.key)}
                        disabled={saving}
                      />
                    ))}
                  </View>
                ) : null}
              </Card>
              {conversations.length > 1 && (
                <Card title="Other conversations">
                  {conversations
                    .filter(({ id }) => id !== recentConversation?.id)
                    .map((conversation) => (
                      <Action
                        key={conversation.id}
                        title={`${conversation.title} · ${conversation.created_at.slice(0, 10)}`}
                        onPress={() => void open(conversation)}
                        disabled={saving}
                      />
                    ))}
                </Card>
              )}
            </>
          )}
          {!panel && selected ? (
            <Card title={selected.title}>
              <Action
                title="Back to coach topics"
                variant="quiet"
                onPress={() => {
                  setSelected(null);
                  setMessages([]);
                  setError("");
                  setShowTopics(true);
                }}
                disabled={saving}
              />
              {messages.map((message) => (
                <View
                  key={message.id}
                  style={[
                    styles.message,
                    message.role === "user" && styles.athleteMessage,
                  ]}
                >
                  <Text style={styles.speaker}>
                    {message.role === "user" ? "You" : "Coach"}
                  </Text>
                  <Body>{message.content}</Body>
                  {message.role === "user" &&
                  !messages.some(
                    (candidate) =>
                      candidate.in_reply_to_message_id === message.id,
                  ) ? (
                    <Action
                      title="Retry coach reply"
                      variant="secondary"
                      onPress={() => void retry(message.id)}
                      disabled={saving}
                    />
                  ) : null}
                </View>
              ))}
              <Field
                label="Message"
                value={draft}
                onChangeText={(value) =>
                  setDrafts((current) => ({ ...current, [selected.id]: value }))
                }
                editable={!saving}
                multiline
                maxLength={4000}
                textAlignVertical="top"
                style={{ minHeight: 96 }}
              />
              {tripSuggestion?.conversation_id === selected.id && (
                <Action
                  title="Review work trip dates and access"
                  onPress={() => {
                    setTripMessage({
                      text: tripSuggestion.content,
                      messageAt: Date.parse(tripSuggestion.created_at),
                    });
                    setTripSuggestion(null);
                  }}
                />
              )}
              <Action
                title={saving ? "Waiting for coach…" : "Send message"}
                onPress={() => void send()}
                disabled={saving || !draft.trim()}
              />
            </Card>
          ) : null}
          {!panel && (
            <Action
              title={
                showSettings ? "Hide Coach settings" : "Open Coach settings"
              }
              variant="secondary"
              compact
              onPress={() => setShowSettings(!showSettings)}
              disabled={saving}
            />
          )}
          {(showSettings || panel === "settings") && (
            <>
              <Card title="Your coaching context">
                <Body>
                  Add details you want the coach to use across topics. Leave a
                  field blank when it does not apply. This is athlete-reported
                  context, not a measurement by the app.
                </Body>
                <Field
                  label="Experience and current baseline"
                  value={context.experience_and_baseline}
                  onChangeText={(value) =>
                    setContext((old) => ({
                      ...old,
                      experience_and_baseline: value,
                    }))
                  }
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                  style={{ minHeight: 80 }}
                />
                <Field
                  label="Weekly availability and travel"
                  value={context.weekly_availability}
                  onChangeText={(value) =>
                    setContext((old) => ({
                      ...old,
                      weekly_availability: value,
                    }))
                  }
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                  style={{ minHeight: 80 }}
                />
                <Field
                  label="Equipment and facility access"
                  value={context.equipment_and_facility_access}
                  onChangeText={(value) =>
                    setContext((old) => ({
                      ...old,
                      equipment_and_facility_access: value,
                    }))
                  }
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                  style={{ minHeight: 80 }}
                />
                <Field
                  label="Training preferences"
                  value={context.training_preferences}
                  onChangeText={(value) =>
                    setContext((old) => ({
                      ...old,
                      training_preferences: value,
                    }))
                  }
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                  style={{ minHeight: 80 }}
                />
                <Field
                  label="Recovery or movement constraints"
                  value={context.recovery_constraints}
                  onChangeText={(value) =>
                    setContext((old) => ({
                      ...old,
                      recovery_constraints: value,
                    }))
                  }
                  multiline
                  maxLength={2000}
                  textAlignVertical="top"
                  style={{ minHeight: 80 }}
                />
                <Action
                  title={saving ? "Saving…" : "Save coaching context"}
                  onPress={() => void saveContext()}
                  disabled={saving}
                />
              </Card>
              {!panel &&
                selected &&
                messages.some(
                  (message) =>
                    message.role === "assistant" && message.provider_model,
                ) && (
                  <Card title="Reply details for this conversation">
                    {messages
                      .filter(
                        (message) =>
                          message.role === "assistant" &&
                          message.provider_model,
                      )
                      .map((message) => (
                        <Body key={message.id}>
                          {message.provider_model} · {message.input_tokens}{" "}
                          input / {message.output_tokens} output tokens
                          {message.context_sources.length > 0
                            ? ` · Context: ${[
                                ...new Set(
                                  message.context_sources.map(
                                    (source) => sourceLabels[source.table],
                                  ),
                                ),
                              ].join(", ")}`
                            : " · No profile or training records supplied"}
                        </Body>
                      ))}
                  </Card>
                )}
              <Card title="AI coaching control">
                <Body>
                  Turning off coaching prevents new data from being sent to
                  OpenAI. It does not delete saved conversation history.
                </Body>
                <Action
                  title="Turn off AI coaching"
                  onPress={() => void disable()}
                  disabled={saving}
                />
              </Card>
            </>
          )}
        </>
      ) : null}
      <Notice>{error}</Notice>
    </>
  );

  const planGroup = !panel ? (
    <View style={styles.planGroup}>
      <Card title="Your plan">
        <Body>
          Review the plan you confirmed, its current position, and the
          information available for guided planning.
        </Body>
        {openPlanningReview ? (
          <Action
            title="Review planning information"
            variant="secondary"
            compact
            onPress={openPlanningReview}
          />
        ) : null}
      </Card>
      <TrainingPositionCard />
      {availabilityEnabled ? (
        <AvailabilitySettings
          tripMessage={tripMessage}
          clearTripMessage={() => setTripMessage(null)}
        />
      ) : null}
    </View>
  ) : null;

  return (
    <Screen
      title={
        panel === "access"
          ? "Training access"
          : panel === "settings"
            ? "Privacy & coaching"
            : "Coach"
      }
      demo={false}
    >
      {panel && closePanel && (
        <Action title="Back to Coach" variant="quiet" onPress={closePanel} />
      )}
      {panel === "settings"
        ? coaching
        : !panel &&
          (weeklyReviewEnabled ? (
            <PlanProposalReview>
              {coaching}
              {planGroup}
            </PlanProposalReview>
          ) : (
            <>
              {coaching}
              {planGroup}
            </>
          ))}
      {availabilityEnabled && panel === "access" ? (
        <AvailabilitySettings
          tripMessage={tripMessage}
          clearTripMessage={() => setTripMessage(null)}
        />
      ) : null}
    </Screen>
  );
}

function CoachRow({
  label,
  title = label,
  onPress,
  disabled,
  expanded,
}: {
  label: string;
  title?: string;
  onPress: () => void;
  disabled: boolean;
  expanded?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, expanded }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        (pressed || disabled) && { opacity: 0.55 },
      ]}
    >
      <Text style={styles.rowTitle}>{title}</Text>
      <Text style={styles.chevron} accessible={false} aria-hidden>
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  planGroup: { gap: 12 },
  topics: { gap: 3 },
  sectionTitle: {
    color: palette.ink,
    fontSize: 19,
    fontWeight: "800",
    marginBottom: 4,
  },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
    borderBottomColor: palette.border,
    borderBottomWidth: 1,
  },
  rowTitle: { flex: 1, color: palette.ink, fontWeight: "700", fontSize: 15 },
  chevron: { fontSize: 22, color: palette.muted },
  message: {
    gap: 6,
    borderRadius: 10,
    borderLeftWidth: 2,
    borderLeftColor: palette.forest,
    padding: 12,
  },
  athleteMessage: { backgroundColor: palette.wash, borderLeftWidth: 0 },
  speaker: { color: palette.forest, fontWeight: "800", fontSize: 13 },
});
