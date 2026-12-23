import {
  isUuid,
  parseCoachCompletion,
  parseCoachReply,
  parseCoachingMessage,
} from "./contract";

describe("coaching contract", () => {
  it("trims valid messages and enforces the prompt size limit", () => {
    expect(parseCoachingMessage("  How should I pace this?  ")).toBe(
      "How should I pace this?",
    );
    expect(() => parseCoachingMessage("  ")).toThrow("Enter a message");
    expect(() => parseCoachingMessage("x".repeat(4001))).toThrow(
      "4000 characters or fewer",
    );
  });

  it("accepts only a non-empty bounded coach reply", () => {
    expect(parseCoachReply({ reply: "  Keep it easy. " })).toEqual({
      reply: "Keep it easy.",
    });
    expect(() => parseCoachReply({ reply: " " })).toThrow("invalid response");
    expect(() => parseCoachReply({ reply: "x".repeat(6001) })).toThrow(
      "invalid response",
    );
    expect(() => parseCoachReply(null)).toThrow("invalid response");
  });

  it("validates model and token usage with the reply", () => {
    expect(
      parseCoachCompletion({
        reply: "Keep it easy.",
        providerModel: "gpt-4.1-mini",
        inputTokens: 100,
        outputTokens: 20,
      }),
    ).toEqual({
      reply: "Keep it easy.",
      providerModel: "gpt-4.1-mini",
      inputTokens: 100,
      outputTokens: 20,
    });
    expect(() =>
      parseCoachCompletion({
        reply: "Keep it easy.",
        providerModel: "gpt-4.1-mini",
        inputTokens: -1,
        outputTokens: 20,
      }),
    ).toThrow("usage information");
  });

  it("validates UUIDs before using identifiers in server requests", () => {
    expect(isUuid("4a9dcfd4-702d-4f3f-8cbe-01ef77485712")).toBe(true);
    expect(isUuid("not-an-id")).toBe(false);
  });
});
