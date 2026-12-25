import { coachingConsentSchema, coachingMessageSchema } from "./schema";

const timestamp = "2027-03-04T11:00:00+00:00";
const athleteId = "40000000-0000-4000-8000-000000000001";

it("accepts UTC offsets returned by PostgREST for coach records", () => {
  expect(
    coachingConsentSchema.parse({
      user_id: athleteId,
      consent_version: "coach-ai-v1",
      consented_at: timestamp,
    }).consented_at,
  ).toBe(timestamp);
  expect(
    coachingMessageSchema.parse({
      id: "40000000-0000-4000-8000-000000000002",
      user_id: athleteId,
      conversation_id: "40000000-0000-4000-8000-000000000003",
      role: "assistant",
      content: "Plan days when the pool is available.",
      in_reply_to_message_id: "40000000-0000-4000-8000-000000000004",
      provider_model: "test-model",
      input_tokens: 10,
      output_tokens: 10,
      context_sources: [
        {
          table: "training_availability",
          id: athleteId,
          updated_at: timestamp,
          version: null,
        },
      ],
      created_at: timestamp,
    }).context_sources[0].updated_at,
  ).toBe(timestamp);
});
