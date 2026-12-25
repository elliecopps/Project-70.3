import { z } from "zod";
import { coachingTopics } from "./contract";

export const coachingTopicSchema = z.enum(coachingTopics);

export const coachingContextInputSchema = z.object({
  experience_and_baseline: z.string().trim().max(2000),
  weekly_availability: z.string().trim().max(2000),
  equipment_and_facility_access: z.string().trim().max(2000),
  training_preferences: z.string().trim().max(2000),
  recovery_constraints: z.string().trim().max(2000),
});

export const coachingContextRowSchema = coachingContextInputSchema.extend({
  user_id: z.uuid(),
  updated_at: z.iso.datetime({ offset: true }),
});

export const coachingConsentSchema = z.object({
  user_id: z.uuid(),
  consent_version: z.literal("coach-ai-v1"),
  consented_at: z.iso.datetime({ offset: true }),
});

export const conversationSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  topic: coachingTopicSchema,
  title: z.string().trim().min(1).max(120),
  created_at: z.iso.datetime({ offset: true }),
});

export const coachingMessageSchema = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  conversation_id: z.uuid(),
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(6000),
  in_reply_to_message_id: z.uuid().nullable(),
  provider_model: z.string().min(1).max(80).nullable(),
  input_tokens: z.number().int().nonnegative().nullable(),
  output_tokens: z.number().int().nonnegative().nullable(),
  context_sources: z.array(
    z.object({
      table: z.enum([
        "athlete_profiles",
        "race_goals",
        "athlete_coaching_context",
        "training_plans",
        "planned_sessions",
        "completed_activities",
        "training_availability",
        "work_trips",
      ]),
      id: z.uuid(),
      updated_at: z.iso.datetime({ offset: true }).nullable(),
      version: z.number().int().positive().nullable(),
    }),
  ),
  created_at: z.iso.datetime({ offset: true }),
});

export type CoachingConsent = z.infer<typeof coachingConsentSchema>;
export type CoachingContext = z.infer<typeof coachingContextInputSchema>;
export type CoachingConversation = z.infer<typeof conversationSchema>;
export type CoachingMessage = z.infer<typeof coachingMessageSchema>;
