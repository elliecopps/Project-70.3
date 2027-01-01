import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import { PlanningReviewScreen } from "./PlanningReviewScreen";
import { todayInZone } from "../planner/schema";

const mockLoadReview = jest.fn();
const mockLoadTrainingTime = jest.fn();
const mockLatestBenchmark = jest.fn();
const owner = "10000000-0000-4000-8000-000000000001";
jest.mock("../initial-plan/repository", () => ({
  loadInitialPlanReview: (...args: unknown[]) => mockLoadReview(...args),
}));
jest.mock("../availability/trainingTimeRepository", () => ({
  loadTrainingTime: (...args: unknown[]) => mockLoadTrainingTime(...args),
}));
jest.mock("../../lib/supabase", () => ({ backend: () => ({}) }));
jest.mock("../benchmarks/repository", () => ({
  createTrainingBenchmarkRepository: () => ({
    latest: (...args: unknown[]) => mockLatestBenchmark(...args),
  }),
}));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: owner } } }),
}));
jest.mock("../account/ProfileContext", () => ({
  useProfileTrainingSettings: () => ({ time_zone: "America/Chicago" }),
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (callback: () => void | (() => void)) =>
    jest
      .requireActual<typeof import("react")>("react")
      .useEffect(callback, [callback]),
}));

const props = {
  onBack: jest.fn(),
  onOpenBaseline: jest.fn(),
  onOpenCalendar: jest.fn(),
  onOpenRaceGoal: jest.fn(),
  onOpenAccess: jest.fn(),
};

const baseline = {
  source: "guided" as const,
  planId: null,
  discipline: "triathlon" as const,
  event: null,
  experience: null,
  recentTraining: {},
  authoringSports: ["bike" as const],
};

beforeEach(() => {
  mockLoadReview.mockReset();
  mockLoadTrainingTime.mockReset().mockResolvedValue({
    minutes: null,
    revision: null,
  });
  mockLatestBenchmark.mockReset().mockResolvedValue(null);
});

it("shows guided context, per-sport permissions, and actionable gaps without inventing prescriptions", async () => {
  mockLoadReview.mockResolvedValue({
    kind: "guided",
    baseline,
    baselineUpdatedAt: "2026-06-01T12:00:00Z",
    goal: null,
    availabilitySummary: null,
    missingInformation: [
      "training event",
      "training experience",
      "race goal and date",
      "recurring training access or travel details",
    ],
  });
  await render(<PlanningReviewScreen {...props} />);

  expect(await screen.findByText("Coach planning snapshot")).toBeTruthy();
  expect((await screen.findAllByText(/No eligible dated test/)).length).toBe(3);
  expect(
    screen.getByRole("header", { name: "Reported training · athlete-entered" }),
  ).toBeTruthy();
  expect(screen.getByText("Bike · Coach authorship enabled")).toBeTruthy();
  expect(screen.getByText("Run · Coach authorship off")).toBeTruthy();
  expect(screen.getByText(/recent training measures by sport/)).toBeTruthy();
  expect(
    screen.getByText(
      "This review contains no workout templates or training targets.",
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(/Source · Athlete-reported baseline · saved 2026-06-01/),
  ).toBeTruthy();
  expect(mockLoadReview).toHaveBeenCalledWith(owner, "America/Chicago");
  expect(mockLoadTrainingTime).toHaveBeenCalledWith(owner);
  expect(mockLatestBenchmark).toHaveBeenCalledWith("swim", expect.any(String));
  expect(mockLatestBenchmark).toHaveBeenCalledWith("bike", expect.any(String));
  expect(mockLatestBenchmark).toHaveBeenCalledWith("run", expect.any(String));
});

it("shows reported zeroes and dated normalized references with explicit units and pool context", async () => {
  mockLoadReview.mockResolvedValue({
    kind: "guided",
    baseline: {
      ...baseline,
      recentTraining: {
        run: { sessions: 0, minutes: 0, distanceMeters: 0 },
        swim: { sessions: 2, minutes: 90, distanceMeters: 3000 },
        strength: { sessions: 0, minutes: 0 },
      },
    },
    baselineUpdatedAt: null,
    goal: {
      name: "Lake Tri",
      distance_label: "70.3 mi",
      race_date: "2026-09-12",
    },
    availabilitySummary: null,
    missingInformation: [],
  });
  mockLatestBenchmark.mockImplementation(async (kind: string) =>
    kind === "swim"
      ? {
          kind: "swim",
          id: "swim-id",
          observedOn: todayInZone("America/Chicago"),
          createdAt: "2026-06-01T12:00:00Z",
          distanceMeters: 400,
          elapsedSeconds: 480,
          poolLengthMeters: 25,
        }
      : null,
  );
  await render(<PlanningReviewScreen {...props} />);
  expect(
    await screen.findByText("0 sessions/week · 0 min/week · 0 m/week"),
  ).toBeTruthy();
  expect(await screen.findByText("Strength")).toBeTruthy();
  expect(await screen.findByText("0 sessions/week · 0 min/week")).toBeTruthy();
  const reportHeading = screen.getByRole("header", {
    name: "Reported training · athlete-entered",
  });
  const benchmarkHeading = screen.getByRole("header", {
    name: "Dated benchmarks · manual test entries",
  });
  expect(reportHeading).toBeTruthy();
  expect(benchmarkHeading).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Review performance benchmarks" }),
  ).toBeTruthy();
  expect(
    await screen.findByText(/2:00 \/100 m reference · tested .* · 25 m pool/),
  ).toBeTruthy();
  expect(screen.getByText("Lake Tri · 70.3 mi · 2026-09-12")).toBeTruthy();
});

it("keeps the confirmed existing plan weeks and date-only workouts visible", async () => {
  mockLoadReview.mockResolvedValue({
    kind: "existing_plan",
    baseline: {
      ...baseline,
      source: "existing_plan",
      planId: "20000000-0000-4000-8000-000000000001",
    },
    baselineUpdatedAt: "2026-06-01T12:00:00Z",
    plan: {
      id: "20000000-0000-4000-8000-000000000001",
      name: "Athlete plan",
      version: 4,
      status: "active",
    },
    linkState: "ready",
    positionState: "ready",
    phase: "base",
    currentWeek: { number: 6, startDate: "2026-06-01", endDate: "2026-06-07" },
    nextWeek: { number: 7, startDate: "2026-06-08", endDate: "2026-06-14" },
    workouts: {
      current: [
        {
          id: "30000000-0000-4000-8000-000000000001",
          training_plan_id: "20000000-0000-4000-8000-000000000001",
          title: "Swim",
          sport: "swim",
          scheduled_date: "2026-06-03",
          scheduled_time: null,
          time_zone: "America/Chicago",
          status: "planned",
          workout_steps: [],
        },
      ],
      next: [],
    },
    missingInformation: [],
  });
  await render(<PlanningReviewScreen {...props} />);

  expect(await screen.findByText(/Base · week 6/)).toBeTruthy();
  expect(screen.getByText("Jun 3 · Swim · Swim")).toBeTruthy();
  expect(screen.getByText(/does not restart it at week one/)).toBeTruthy();
  expect(screen.getByText(/No known omissions were reported/)).toBeTruthy();
  expect(mockLoadTrainingTime).not.toHaveBeenCalled();
});

it("offers retry after a load failure", async () => {
  mockLoadReview
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ kind: "missing_baseline" });
  await render(<PlanningReviewScreen {...props} />);
  expect(
    await screen.findByText(
      "Could not load your planning review. Check your connection and retry.",
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Retry review" }));
  await waitFor(() => expect(mockLoadReview).toHaveBeenCalledTimes(2));
  expect(await screen.findByText("No saved planning baseline")).toBeTruthy();
});
