import { z } from "zod";
import { backend } from "../../lib/supabase";
import { CoachingTopic, parseCoachingMessage } from "./contract";
import {
  coachingConsentSchema,
  coachingContextInputSchema,
  coachingContextRowSchema,
  coachingMessageSchema,
  CoachingContext,
  conversationSchema,
  CoachingConversation,
} from "./schema";

const consentVersion = "coach-ai-v1" as const;
const topicTitles: Record<CoachingTopic, string> = {
  technique: "Technique & Questions",
  workout_log: "Workout Log & Feedback",
  weekly_planning: "Weekly Planning & Review",
  nutrition: "Nutrition & Fueling",
};

async function ownerId() {
  const { data, error } = await backend().auth.getUser();
  if (error || !data.user) throw new Error("Sign in again to continue.");
  return data.user.id;
}

export async function loadCoachingConsent() {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("ai_coaching_consents")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load AI coaching consent.");
  return data ? coachingConsentSchema.parse(data) : null;
}

export async function grantCoachingConsent() {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("ai_coaching_consents")
    .upsert({ user_id: userId, consent_version: consentVersion })
    .select()
    .single();
  if (error) throw new Error("Could not save your AI coaching consent.");
  return coachingConsentSchema.parse(data);
}

export async function revokeCoachingConsent() {
  const userId = await ownerId();
  const { error } = await backend()
    .from("ai_coaching_consents")
    .delete()
    .eq("user_id", userId);
  if (error) throw new Error("Could not turn off AI coaching.");
}

export async function loadCoachingContext() {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("athlete_coaching_context")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Could not load coaching context.");
  if (!data) {
    return coachingContextInputSchema.parse({
      experience_and_baseline: "",
      weekly_availability: "",
      equipment_and_facility_access: "",
      training_preferences: "",
      recovery_constraints: "",
    });
  }
  return coachingContextRowSchema.parse(data);
}

export async function saveCoachingContext(value: CoachingContext) {
  const userId = await ownerId();
  const input = coachingContextInputSchema.parse(value);
  const { data, error } = await backend()
    .from("athlete_coaching_context")
    .upsert({ ...input, user_id: userId })
    .select()
    .single();
  if (error) throw new Error("Could not save coaching context.");
  return coachingContextRowSchema.parse(data);
}

export async function loadConversations() {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("coaching_conversations")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Could not load coach conversations.");
  return z.array(conversationSchema).parse(data);
}

export async function createConversation(topic: CoachingTopic) {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("coaching_conversations")
    .insert({ user_id: userId, topic, title: topicTitles[topic] })
    .select()
    .single();
  if (error) throw new Error("Could not start a coach conversation.");
  return conversationSchema.parse(data);
}

export async function loadMessages(conversationId: string) {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("coaching_messages")
    .select("*")
    .eq("user_id", userId)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Could not load conversation messages.");
  return z.array(coachingMessageSchema).parse(data).reverse();
}

export async function saveUserMessage(
  conversation: CoachingConversation,
  value: string,
) {
  const content = parseCoachingMessage(value);
  const userId = await ownerId();
  const { data: message, error } = await backend()
    .from("coaching_messages")
    .insert({
      user_id: userId,
      conversation_id: conversation.id,
      role: "user",
      content,
    })
    .select()
    .single();
  if (error) throw new Error("Could not save your message.");
  return coachingMessageSchema.parse(message);
}

export async function retryCoachReply(messageId: string) {
  const userId = await ownerId();
  const { data, error } = await backend()
    .from("coaching_messages")
    .select("conversation_id")
    .eq("user_id", userId)
    .eq("id", messageId)
    .eq("role", "user")
    .maybeSingle();
  if (error || !data) throw new Error("That message could not be retried.");
  return requestCoachReply(data.conversation_id, messageId);
}

export async function requestCoachReply(
  conversationId: string,
  messageId: string,
) {
  const { data, error } = await backend().functions.invoke("coach", {
    body: { conversation_id: conversationId, message_id: messageId },
  });
  if (error) {
    const status =
      error.context instanceof Response ? error.context.status : undefined;
    if (status === 429)
      throw new Error("Daily coach limit reached. Try again tomorrow.");
    if (status === 503)
      throw new Error(
        "AI coaching is not configured yet. Ask the administrator to finish setup.",
      );
    if (status === 401)
      throw new Error("Your session expired. Sign in again to continue.");
    throw new Error(
      "Your message was saved, but the coach did not reply. Check your connection and retry.",
    );
  }
  const parsed = coachingMessageSchema.safeParse(data?.message);
  if (!parsed.success) throw new Error("Coach reply could not be verified.");
  return parsed.data;
}
