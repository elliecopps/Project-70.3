import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { TrainingBaselineScreen } from "./TrainingBaselineScreen";

const mockLoadBaseline = jest.fn();
const mockLoadBaselinePlans = jest.fn();
const mockSaveBaseline = jest.fn();
const mockImportPlan = jest.fn();
const owner = "10000000-0000-4000-8000-000000000001";
const imported = "10000000-0000-4000-8000-000000000099";

jest.mock("./repository", () => ({
  loadBaseline: (...args: unknown[]) => mockLoadBaseline(...args),
  loadBaselinePlans: (...args: unknown[]) => mockLoadBaselinePlans(...args),
  saveBaseline: (...args: unknown[]) => mockSaveBaseline(...args),
}));
jest.mock("../planner/repository", () => ({
  importPlan: (...args: unknown[]) => mockImportPlan(...args),
  addWorkout: jest.fn(),
  saveGoal: jest.fn(),
}));
jest.mock("../planner/PlannerProvider", () => ({
  useOptionalPlanner: () => ({
    sessions: [],
    loading: false,
    error: "",
    reload: jest.fn().mockResolvedValue(undefined),
  }),
}));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: owner } } }),
}));
jest.mock("./draft", () => ({
  loadBaselineDraft: jest.fn().mockResolvedValue(null),
  saveBaselineDraft: jest.fn().mockResolvedValue(undefined),
  clearBaselineDraft: jest.fn().mockResolvedValue(undefined),
}));

beforeEach(() => {
  mockLoadBaseline.mockReset().mockResolvedValue(null);
  mockLoadBaselinePlans.mockReset().mockResolvedValue([]);
  mockSaveBaseline.mockReset();
  mockImportPlan.mockReset().mockResolvedValue(imported);
});

it("keeps the exact imported plan selected and requires review before saving", async () => {
  mockLoadBaselinePlans
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      { id: imported, name: "My reviewed plan", version: 3 },
    ]);
  mockSaveBaseline.mockResolvedValue({
    source: "existing_plan",
    planId: imported,
    discipline: "triathlon",
    event: "tri_70_3",
    experience: null,
    recentTraining: {},
    authoringSports: [],
    revision: 1,
  });
  await render(<TrainingBaselineScreen onBack={jest.fn()} />);
  await waitFor(() =>
    expect(
      screen.getByText("Choose how to describe your baseline"),
    ).toBeTruthy(),
  );

  await fireEvent.press(
    screen.getByRole("button", { name: "Use an existing active plan" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Import and review a plan" }),
  );
  const plan = {
    name: "My reviewed plan",
    workouts: [
      {
        title: "Ride",
        sport: "bike",
        date: "2027-04-05",
        timeZone: "America/Chicago",
        steps: [{ id: "ride", label: "Steady", instruction: "Ride steadily." }],
      },
    ],
  };
  await fireEvent.changeText(
    screen.getByLabelText("Plan JSON"),
    JSON.stringify(plan),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Preview plan" }));
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm plan import" }),
  );
  await waitFor(() =>
    expect(
      screen.getByText(/Selected: My reviewed plan, version 3/),
    ).toBeTruthy(),
  );
  expect(mockImportPlan).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Review baseline" })).toBeEnabled();

  await fireEvent.press(
    screen.getByRole("button", { name: "Review baseline" }),
  );
  expect(
    screen.getAllByText(/My reviewed plan · version 3/).length,
  ).toBeGreaterThan(0);
  expect(mockSaveBaseline).not.toHaveBeenCalled();
});

it("really reloads after an initial read error and a stale save response", async () => {
  const baseline = {
    source: "guided",
    planId: null,
    discipline: "running",
    event: null,
    experience: null,
    recentTraining: {},
    authoringSports: [],
    revision: 2,
  };
  mockLoadBaseline
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(baseline)
    .mockResolvedValueOnce({ ...baseline, revision: 3 });
  mockSaveBaseline.mockRejectedValueOnce(
    new Error("Your baseline changed since you opened it."),
  );
  await render(<TrainingBaselineScreen onBack={jest.fn()} />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Retry loading" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Review baseline" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save baseline" }));
  expect(mockSaveBaseline).toHaveBeenLastCalledWith(
    expect.objectContaining({ source: "guided" }),
    2,
  );
  await fireEvent.press(
    await screen.findByRole("button", {
      name: "Reload saved baseline and replace current edits",
    }),
  );
  expect(await screen.findByText(/Saved revision 3/)).toBeTruthy();
  expect(mockLoadBaseline).toHaveBeenCalledTimes(3);
});
