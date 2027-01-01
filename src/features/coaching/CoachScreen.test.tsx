import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { CoachScreen } from "./CoachScreen";

const mockLoadConsent = jest.fn();
const mockGrantConsent = jest.fn();
const mockLoadContext = jest.fn();
const mockLoadConversations = jest.fn();
const mockCreateConversation = jest.fn();
const mockSaveMessage = jest.fn();
const mockRequestReply = jest.fn();
const mockLoadMessages = jest.fn();
const mockRetryReply = jest.fn();
const mockSaveContext = jest.fn();
const mockRevoke = jest.fn();
const mockLoadActivePosition = jest.fn();
const mockSavePosition = jest.fn();

jest.mock("./repository", () => ({
  loadCoachingConsent: (...args: unknown[]) => mockLoadConsent(...args),
  grantCoachingConsent: (...args: unknown[]) => mockGrantConsent(...args),
  loadCoachingContext: (...args: unknown[]) => mockLoadContext(...args),
  loadConversations: (...args: unknown[]) => mockLoadConversations(...args),
  createConversation: (...args: unknown[]) => mockCreateConversation(...args),
  saveUserMessage: (...args: unknown[]) => mockSaveMessage(...args),
  requestCoachReply: (...args: unknown[]) => mockRequestReply(...args),
  loadMessages: (...args: unknown[]) => mockLoadMessages(...args),
  retryCoachReply: (...args: unknown[]) => mockRetryReply(...args),
  saveCoachingContext: (...args: unknown[]) => mockSaveContext(...args),
  revokeCoachingConsent: (...args: unknown[]) => mockRevoke(...args),
  loadActiveTrainingPosition: (...args: unknown[]) =>
    mockLoadActivePosition(...args),
  saveActiveTrainingPosition: (...args: unknown[]) => mockSavePosition(...args),
}));

const conversation = {
  id: "40000000-0000-4000-8000-000000000004",
  user_id: "10000000-0000-4000-8000-000000000001",
  topic: "weekly_planning" as const,
  title: "Weekly Planning & Review",
  created_at: "2026-12-24T09:00:00Z",
};
const userMessage = {
  id: "50000000-0000-4000-8000-000000000005",
  user_id: conversation.user_id,
  conversation_id: conversation.id,
  role: "user" as const,
  content: "I travel Wednesday.",
  in_reply_to_message_id: null,
  provider_model: null,
  input_tokens: null,
  output_tokens: null,
  context_sources: [],
  created_at: "2026-12-24T09:01:00Z",
};
const assistantMessage = {
  id: "60000000-0000-4000-8000-000000000006",
  user_id: conversation.user_id,
  conversation_id: conversation.id,
  role: "assistant" as const,
  content: "I can review the schedule around that.",
  in_reply_to_message_id: userMessage.id,
  provider_model: "gpt-4.1-mini",
  input_tokens: 120,
  output_tokens: 12,
  context_sources: [
    {
      table: "race_goals",
      id: "70000000-0000-4000-8000-000000000007",
      updated_at: "2026-12-24T09:00:00Z",
      version: null,
    },
  ],
  created_at: "2026-12-24T09:01:01Z",
};

beforeEach(() => {
  mockLoadConsent.mockReset();
  mockGrantConsent.mockReset();
  mockLoadContext.mockReset();
  mockLoadConversations.mockReset();
  mockCreateConversation.mockReset();
  mockSaveMessage.mockReset();
  mockRequestReply.mockReset();
  mockLoadMessages.mockReset();
  mockRetryReply.mockReset();
  mockSaveContext.mockReset();
  mockRevoke.mockReset();
  mockLoadActivePosition.mockReset();
  mockSavePosition.mockReset();
  mockLoadActivePosition.mockResolvedValue({
    plans: [],
    plan: null,
    position: null,
    timeZone: null,
  });
  mockLoadConsent.mockResolvedValue(null);
  mockLoadContext.mockResolvedValue({
    experience_and_baseline: "",
    weekly_availability: "",
    equipment_and_facility_access: "",
    training_preferences: "",
    recovery_constraints: "",
  });
  mockLoadConversations.mockResolvedValue([]);
});

it("requires consent before showing the conversation controls", async () => {
  await render(<CoachScreen />);
  expect(await screen.findByText(/sent to OpenAI/)).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Enable AI coaching" }),
  ).toBeTruthy();
  expect(screen.queryByLabelText("Message")).toBeNull();
});

it("saves and displays a topic conversation and validated reply", async () => {
  mockLoadConsent.mockResolvedValueOnce(null).mockResolvedValueOnce({
    user_id: conversation.user_id,
    consent_version: "coach-ai-v1",
    consented_at: "2026-12-24T09:00:00Z",
  });
  mockGrantConsent.mockResolvedValue({});
  mockCreateConversation.mockResolvedValue(conversation);
  mockSaveMessage.mockResolvedValue(userMessage);
  mockRequestReply.mockResolvedValue(assistantMessage);

  await render(<CoachScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Enable AI coaching" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a topic" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Start Weekly Planning & Review" }),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Start Weekly Planning & Review" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Message"),
    "I travel Wednesday.",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Send message" }));

  expect(mockCreateConversation).toHaveBeenCalledWith("weekly_planning");
  expect(mockSaveMessage).toHaveBeenCalledWith(
    conversation,
    "I travel Wednesday.",
  );
  await waitFor(() =>
    expect(
      screen.getByText("I can review the schedule around that."),
    ).toBeTruthy(),
  );
  expect(screen.queryByText(/gpt-4.1-mini/)).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", { name: "Open Coach settings" }),
  );
  expect(screen.getByText(/gpt-4.1-mini.*120 input/)).toBeTruthy();
});

it("keeps a saved message retryable when the provider is unavailable", async () => {
  mockLoadConsent.mockResolvedValueOnce(null).mockResolvedValueOnce({
    user_id: conversation.user_id,
    consent_version: "coach-ai-v1",
    consented_at: "2026-12-24T09:00:00Z",
  });
  mockGrantConsent.mockResolvedValue({});
  mockCreateConversation.mockResolvedValue(conversation);
  mockSaveMessage.mockResolvedValue(userMessage);
  mockRequestReply.mockRejectedValue(
    new Error("Your message was saved, but the coach did not reply."),
  );
  mockLoadMessages.mockResolvedValue([userMessage]);

  await render(<CoachScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Enable AI coaching" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Choose a topic" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Start Weekly Planning & Review" }),
    ).toBeTruthy(),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Start Weekly Planning & Review" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Message"),
    "I travel Wednesday.",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Send message" }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Retry coach reply" }),
    ).toBeTruthy(),
  );
  expect(screen.getByText(/did not reply/)).toBeTruthy();
});

it("turns off coaching and hides the conversation controls", async () => {
  mockLoadConsent.mockResolvedValue({
    user_id: conversation.user_id,
    consent_version: "coach-ai-v1",
    consented_at: "2026-12-24T09:00:00Z",
  });
  mockRevoke.mockResolvedValue(undefined);

  await render(<CoachScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Open Coach settings" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Turn off AI coaching" }),
  );

  expect(mockRevoke).toHaveBeenCalledTimes(1);
  expect(await screen.findByText(/sent to OpenAI/)).toBeTruthy();
  expect(screen.queryByLabelText("Message")).toBeNull();
});

it("keeps unsent text in its originating conversation", async () => {
  mockLoadConsent.mockResolvedValue({});
  mockLoadConversations.mockResolvedValue([
    conversation,
    {
      ...conversation,
      id: "40000000-0000-4000-8000-000000000009",
      title: "Nutrition & Fueling",
      topic: "nutrition",
    },
  ]);
  mockLoadMessages.mockResolvedValue([]);

  await render(<CoachScreen />);
  await fireEvent.press(
    await screen.findByRole("button", { name: /Weekly Planning & Review ·/ }),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Message"),
    "My travel dates",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to coach topics" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /Nutrition & Fueling ·/ }),
  );
  expect(screen.getByLabelText("Message")).toHaveProp("value", "");
  expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Message"), "My race meal");
  await fireEvent.press(
    screen.getByRole("button", { name: "Back to coach topics" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: /Weekly Planning & Review ·/ }),
  );
  expect(screen.getByLabelText("Message")).toHaveProp(
    "value",
    "My travel dates",
  );
  expect(mockSaveMessage).not.toHaveBeenCalled();
});
