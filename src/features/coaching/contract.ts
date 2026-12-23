export const coachingTopics = [
  "technique",
  "workout_log",
  "weekly_planning",
  "nutrition",
] as const;

export type CoachingTopic = (typeof coachingTopics)[number];

export const maxCoachingMessageLength = 4000;

export type CoachReply = Readonly<{ reply: string }>;
export type CoachCompletion = Readonly<{
  reply: string;
  providerModel: string;
  inputTokens: number;
  outputTokens: number;
}>;

export function parseCoachReply(value: unknown): CoachReply {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Coach returned an invalid response.");
  }
  const reply = (value as Record<string, unknown>).reply;
  if (
    typeof reply !== "string" ||
    reply.trim().length === 0 ||
    reply.length > 6000
  ) {
    throw new Error("Coach returned an invalid response.");
  }
  return { reply: reply.trim() };
}

export function parseCoachCompletion(value: unknown): CoachCompletion {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Coach returned an invalid response.");
  }
  const row = value as Record<string, unknown>;
  const { reply } = parseCoachReply({ reply: row.reply });
  if (
    typeof row.providerModel !== "string" ||
    row.providerModel.length < 1 ||
    row.providerModel.length > 80 ||
    typeof row.inputTokens !== "number" ||
    !Number.isInteger(row.inputTokens) ||
    row.inputTokens < 0 ||
    typeof row.outputTokens !== "number" ||
    !Number.isInteger(row.outputTokens) ||
    row.outputTokens < 0
  ) {
    throw new Error("Coach returned invalid usage information.");
  }
  return {
    reply,
    providerModel: row.providerModel,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
  };
}

export function parseCoachingMessage(value: string): string {
  const message = value.trim();
  if (!message) throw new Error("Enter a message for the coach.");
  if (message.length > maxCoachingMessageLength) {
    throw new Error(
      `Messages must be ${maxCoachingMessageLength} characters or fewer.`,
    );
  }
  return message;
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}
