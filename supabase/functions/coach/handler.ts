import {
  CoachCompletion,
  CoachingTopic,
  isUuid,
  parseCoachCompletion,
} from "../../../src/features/coaching/contract.ts";

export type CoachStoredMessage = Readonly<{
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  user_id?: string;
  conversation_id?: string;
  in_reply_to_message_id?: string | null;
  provider_model?: string | null;
  input_tokens?: number | null;
  output_tokens?: number | null;
  context_sources?: unknown[];
}>;

export type CoachConversation = Readonly<{
  id: string;
  topic: CoachingTopic;
}>;

export type CoachContextSource = Readonly<{
  table:
    | "athlete_profiles"
    | "race_goals"
    | "athlete_coaching_context"
    | "training_plans"
    | "planned_sessions"
    | "completed_activities"
    | "training_availability"
    | "work_trips";
  id: string;
  updated_at: string | null;
  version: number | null;
}>;

export type CoachContextSnapshot = Readonly<{
  data: unknown;
  sources: readonly CoachContextSource[];
}>;

export type CoachDependencies = Readonly<{
  isConfigured: () => boolean;
  verifyUser: (authorization: string) => Promise<string | null>;
  hasConsent: (userId: string, authorization: string) => Promise<boolean>;
  getConversation: (
    userId: string,
    conversationId: string,
    authorization: string,
  ) => Promise<CoachConversation | null>;
  getMessage: (
    userId: string,
    conversationId: string,
    messageId: string,
    authorization: string,
  ) => Promise<CoachStoredMessage | null>;
  listRecentMessages: (
    userId: string,
    conversationId: string,
    limit: number,
    authorization: string,
  ) => Promise<readonly CoachStoredMessage[]>;
  getContext: (
    userId: string,
    topic: CoachingTopic,
    authorization: string,
  ) => Promise<CoachContextSnapshot>;
  findReply: (
    userId: string,
    messageId: string,
    authorization: string,
  ) => Promise<CoachStoredMessage | null>;
  consumeDailyLimit: (userId: string) => Promise<boolean>;
  generateReply: (input: {
    topic: CoachingTopic;
    context: unknown;
    messages: readonly CoachStoredMessage[];
  }) => Promise<unknown>;
  saveReply: (
    userId: string,
    conversationId: string,
    messageId: string,
    completion: CoachCompletion,
    sources: readonly CoachContextSource[],
  ) => Promise<CoachStoredMessage>;
}>;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  });
}

export function createCoachHandler(deps: CoachDependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response("ok", { headers: corsHeaders });
    }
    if (request.method !== "POST")
      return json(405, { error: "Method not allowed." });

    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json(401, { error: "Sign in to use coaching." });
    }

    let body: unknown;
    try {
      const raw = await request.text();
      if (raw.length > 2000) return json(413, { error: "Request too large." });
      body = JSON.parse(raw);
    } catch {
      return json(400, { error: "Invalid request." });
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(400, { error: "Invalid request." });
    }
    const value = body as Record<string, unknown>;
    if (
      Object.keys(value).length !== 2 ||
      !isUuid(value.conversation_id) ||
      !isUuid(value.message_id)
    ) {
      return json(400, { error: "Invalid request." });
    }

    try {
      const userId = await deps.verifyUser(authorization);
      if (!userId) return json(401, { error: "Sign in to use coaching." });
      if (!(await deps.hasConsent(userId, authorization))) {
        return json(403, { error: "Enable AI coaching consent first." });
      }
      if (!deps.isConfigured()) {
        return json(503, { error: "AI coaching is not configured yet." });
      }

      const conversation = await deps.getConversation(
        userId,
        value.conversation_id,
        authorization,
      );
      if (!conversation) return json(404, { error: "Conversation not found." });
      const message = await deps.getMessage(
        userId,
        conversation.id,
        value.message_id,
        authorization,
      );
      if (!message || message.role !== "user") {
        return json(404, { error: "Message not found." });
      }

      const existingReply = await deps.findReply(
        userId,
        message.id,
        authorization,
      );
      if (existingReply) return json(200, { message: existingReply });
      if (!(await deps.consumeDailyLimit(userId))) {
        return json(429, { error: "Daily coach limit reached." });
      }

      const [contextSnapshot, recentMessages] = await Promise.all([
        deps.getContext(userId, conversation.topic, authorization),
        deps.listRecentMessages(userId, conversation.id, 8, authorization),
      ]);
      const messages = recentMessages.some((item) => item.id === message.id)
        ? recentMessages.slice(-8)
        : [...recentMessages.slice(-7), message];
      if (!(await deps.hasConsent(userId, authorization))) {
        return json(403, { error: "Enable AI coaching consent first." });
      }
      const completion = parseCoachCompletion(
        await deps.generateReply({
          topic: conversation.topic,
          context: contextSnapshot.data,
          messages,
        }),
      );
      try {
        const reply = await deps.saveReply(
          userId,
          conversation.id,
          message.id,
          completion,
          contextSnapshot.sources,
        );
        return json(200, { message: reply });
      } catch {
        // A concurrent retry may have saved the unique reply after our first lookup.
        const racedReply = await deps.findReply(
          userId,
          message.id,
          authorization,
        );
        if (racedReply) return json(200, { message: racedReply });
        throw new Error("Coach reply could not be confirmed.");
      }
    } catch {
      return json(502, {
        error: "Coach service is unavailable. Retry in a moment.",
      });
    }
  };
}
