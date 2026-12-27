// Test doubles keep the asynchronous Edge Function dependency interface.
// deno-lint-ignore-file require-await
import { createCoachHandler, CoachDependencies } from "./handler.ts";

const userA = "10000000-0000-4000-8000-000000000001";
const conversationA = "20000000-0000-4000-8000-000000000002";
const messageA = "30000000-0000-4000-8000-000000000003";

function request(
  token = "test",
  conversationId = conversationA,
  messageId = messageA,
) {
  return new Request("https://local.test/coach", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      conversation_id: conversationId,
      message_id: messageId,
    }),
  });
}

function dependencies(overrides: Partial<CoachDependencies> = {}) {
  const saved: string[] = [];
  const calls: string[] = [];
  const base: CoachDependencies = {
    isConfigured: () => true,
    verifyUser: async () => userA,
    hasConsent: async () => true,
    getConversation: async () => ({
      id: conversationA,
      topic: "weekly_planning",
    }),
    getMessage: async () => ({
      id: messageA,
      role: "user",
      content: "Can I move my swim?",
      created_at: "2026-12-24T09:00:00Z",
    }),
    listRecentMessages: async (
      _userId,
      _conversationId,
      _limit,
      authorization,
    ) => {
      calls.push(`messages:${authorization}`);
      return [
        {
          id: messageA,
          role: "user",
          content: "Can I move my swim?",
          created_at: "2026-12-24T09:00:00Z",
        },
      ];
    },
    getContext: async (userId, _topic, authorization) => {
      calls.push(`context:${userId}:${authorization}`);
      return { data: { goal: "70.3" }, sources: [] };
    },
    findReply: async () => null,
    consumeDailyLimit: async () => true,
    generateReply: async ({ topic, context, messages }) => {
      calls.push(
        `generate:${topic}:${JSON.stringify(context)}:${messages.length}`,
      );
      return {
        reply: "I can help review the schedule.",
        providerModel: "gpt-4.1-mini",
        inputTokens: 120,
        outputTokens: 12,
      };
    },
    saveReply: async (userId, convId, replyTo, completion) => {
      saved.push(completion.reply);
      return {
        id: "40000000-0000-4000-8000-000000000004",
        user_id: userId,
        conversation_id: convId,
        role: "assistant",
        content: completion.reply,
        provider_model: completion.providerModel,
        input_tokens: completion.inputTokens,
        output_tokens: completion.outputTokens,
        context_sources: [],
        in_reply_to_message_id: replyTo,
        created_at: "2026-12-24T09:00:01Z",
      };
    },
  };
  return { deps: { ...base, ...overrides }, calls, saved };
}

Deno.test(
  "rejects requests without an authenticated bearer token",
  async () => {
    const { deps } = dependencies();
    const handler = createCoachHandler(deps);
    const response = await handler(
      new Request("https://local.test/coach", { method: "POST" }),
    );
    if (response.status !== 401)
      throw new Error(`Expected 401, got ${response.status}`);
  },
);

Deno.test(
  "requires explicit AI data consent before reading the conversation",
  async () => {
    const { deps } = dependencies({
      hasConsent: async () => false,
      getConversation: async () => {
        throw new Error("conversation read before consent");
      },
    });
    const response = await createCoachHandler(deps)(request());
    if (response.status !== 403)
      throw new Error(`Expected 403, got ${response.status}`);
  },
);

Deno.test(
  "stores a validated reply and sends scoped history/context to the provider",
  async () => {
    const { deps, calls, saved } = dependencies();
    const response = await createCoachHandler(deps)(request());
    const result = await response.json();
    if (response.status !== 200)
      throw new Error(`Expected 200, got ${response.status}`);
    if (result.message.content !== "I can help review the schedule.") {
      throw new Error("Expected validated coach reply.");
    }
    if (saved.length !== 1) throw new Error("Expected one saved reply.");
    if (!calls.some((call) => call === `context:${userA}:Bearer test`)) {
      throw new Error("Expected per-request authorization for context reads.");
    }
  },
);

Deno.test(
  "reuses an existing reply without another provider request",
  async () => {
    let generated = false;
    const { deps } = dependencies({
      findReply: async () => ({
        id: "40000000-0000-4000-8000-000000000004",
        role: "assistant",
        content: "Already saved.",
        created_at: "2026-12-24T09:00:01Z",
      }),
      generateReply: async () => {
        generated = true;
        return {
          reply: "Duplicate.",
          providerModel: "gpt-4.1-mini",
          inputTokens: 10,
          outputTokens: 10,
        };
      },
    });
    const response = await createCoachHandler(deps)(request());
    const result = await response.json();
    if (
      response.status !== 200 ||
      result.message.content !== "Already saved."
    ) {
      throw new Error("Expected existing reply.");
    }
    if (generated) throw new Error("Provider should not be called for retry.");
  },
);

Deno.test("refuses invalid provider output without saving it", async () => {
  let saved = false;
  const { deps } = dependencies({
    generateReply: async () => ({ reply: " " }),
    saveReply: async () => {
      saved = true;
      throw new Error("unexpected save");
    },
  });
  const response = await createCoachHandler(deps)(request());
  if (response.status !== 502)
    throw new Error(`Expected 502, got ${response.status}`);
  if (saved) throw new Error("Invalid provider output must not be persisted.");
});

Deno.test("enforces the server-side daily request limit", async () => {
  let generated = false;
  const { deps } = dependencies({
    consumeDailyLimit: async () => false,
    generateReply: async () => {
      generated = true;
      return { reply: "This should not be generated." };
    },
  });
  const response = await createCoachHandler(deps)(request());
  if (response.status !== 429)
    throw new Error(`Expected 429, got ${response.status}`);
  if (generated) throw new Error("Quota denial should precede provider use.");
});

Deno.test(
  "keeps bearer tokens request-scoped when two athletes call concurrently",
  async () => {
    const seen: string[] = [];
    const { deps } = dependencies({
      verifyUser: async (authorization) =>
        authorization.endsWith("a")
          ? userA
          : "50000000-0000-4000-8000-000000000005",
      getConversation: async (_userId, id) => ({
        id,
        topic: "weekly_planning",
      }),
      getMessage: async (_userId, id, messageId) => ({
        id: messageId,
        role: "user",
        content: "Check my week.",
        created_at: "2026-12-24T09:00:00Z",
        conversation_id: id,
      }),
      getContext: async (userId, _topic, authorization) => {
        seen.push(`${userId}:${authorization}`);
        return { data: {}, sources: [] };
      },
      listRecentMessages: async (
        _userId,
        _conversationId,
        _limit,
        authorization,
      ) => {
        seen.push(`history:${authorization}`);
        return [];
      },
    });
    const handler = createCoachHandler(deps);
    const secondConversation = "60000000-0000-4000-8000-000000000006";
    const secondMessage = "70000000-0000-4000-8000-000000000007";
    const secondRequest = request("token-b", secondConversation, secondMessage);
    const firstRequest = request("token-a");
    const [first, second] = await Promise.all([
      handler(firstRequest),
      handler(secondRequest),
    ]);
    if (first.status !== 200 || second.status !== 200) {
      throw new Error("Both concurrent requests should complete.");
    }
    if (!seen.includes(`${userA}:Bearer token-a`))
      throw new Error("User A token mismatch.");
    if (!seen.includes(`50000000-0000-4000-8000-000000000005:Bearer token-b`)) {
      throw new Error("User B token mismatch.");
    }
    if (!seen.includes("history:Bearer token-b"))
      throw new Error("User B token mismatch.");
  },
);

Deno.test(
  "checks consent again before submitting a prepared provider request",
  async () => {
    let consent = true;
    let generated = false;
    const { deps, saved } = dependencies({
      hasConsent: async () => consent,
      getContext: async () => {
        consent = false;
        return { data: { goal: "Fictional race" }, sources: [] };
      },
      generateReply: async () => {
        generated = true;
        throw new Error("Unexpected provider request.");
      },
    });
    const response = await createCoachHandler(deps)(request());
    if (response.status !== 403 || generated || saved.length !== 0) {
      throw new Error(
        "Revocation during retrieval must prevent provider dispatch.",
      );
    }
  },
);
