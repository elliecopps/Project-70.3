import { fireEvent, render, screen } from "@testing-library/react-native";
import { ProfileProvider } from "../account/ProfileContext";
import type { TrainingBenchmark } from "../benchmarks/model";
import WorkoutDetailRoute from "./WorkoutDetailScreen";
import type { Activity } from "./activities";
import { localDateSchema, type SessionRow, todayInZone } from "./schema";

let mockConnected = false;
let mockId: string | undefined = "demo-swim";
let mockActivities: Activity[] = [];
const mockLatestBenchmark = jest.fn<
  Promise<TrainingBenchmark | null>,
  [string, string]
>();
const ride: SessionRow = {
  id: "40000000-0000-4000-8000-000000000005",
  title: "Personal ride",
  sport: "bike",
  scheduled_date: "2027-01-04",
  scheduled_time: null,
  time_zone: "America/Chicago",
  status: "planned",
  workout_steps: [
    {
      id: "warm",
      label: "Warm up",
      instruction: "Easy spin",
      durationMinutes: 10,
    },
    {
      id: "main",
      label: "Main set",
      instruction: "Follow your prescribed effort.",
      repeats: 3,
      durationMinutes: 5,
      restSeconds: 0,
    },
  ],
};
let mockSession = ride;
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: mockId }),
  useRouter: () => ({
    canGoBack: () => false,
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
  }),
}));
jest.mock("../../lib/supabase", () => ({
  backend: () => ({}),
  get supabase() {
    return mockConnected ? {} : null;
  },
}));
jest.mock("../benchmarks/repository", () => ({
  createTrainingBenchmarkRepository: () => ({ latest: mockLatestBenchmark }),
}));
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({
    session: mockConnected
      ? { user: { id: "31000000-0000-4000-8000-000000000001" } }
      : null,
  }),
}));
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({
    sessions: [mockSession],
    activities: mockActivities,
    loading: false,
    error: "",
    reload: jest.fn(),
  }),
}));

it("opens the structured editor directly from workout detail", async () => {
  mockConnected = true;
  mockId = mockSession.id;
  try {
    await render(<WorkoutDetailRoute />);
    await fireEvent.press(screen.getByRole("button", { name: "Edit workout" }));
    expect(screen.getByLabelText("Step 1 name").props.value).toBe("Warm up");
    await fireEvent.changeText(screen.getByLabelText("Step 1 name"), "Draft");
    expect(
      screen.getByRole("button", { name: "Discard unsaved edits" }),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Step 2 rest in seconds (optional)").props.value,
    ).toBe("0");
    expect(
      screen.getByRole("button", { name: "Save workout details" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Mark workout skipped" }),
    ).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Record actual activity" }),
    ).toBeNull();
    await fireEvent.press(
      screen.getByRole("button", { name: "Discard unsaved edits" }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Edit workout" }));
    expect(screen.getByLabelText("Step 1 name")).toHaveProp("value", "Warm up");
  } finally {
    mockConnected = false;
    mockId = "demo-swim";
  }
});

it("shows ordered swim blocks, repeats, rest, and lengths from the explicit demo pool", async () => {
  await render(<WorkoutDetailRoute />);
  expect(screen.getByRole("header", { name: "Warm up" })).toBeTruthy();
  expect(screen.getByRole("header", { name: "Technique" })).toBeTruthy();
  expect(screen.getByRole("header", { name: "Cool down" })).toBeTruthy();
  expect(screen.getByText(/8 × 50 m/)).toBeTruthy();
  expect(screen.getByText("20 sec rest")).toBeTruthy();
  expect(screen.getByText("8 × 50 m · 2 lengths each")).toBeTruthy();
  expect(screen.getByText("25 m")).toBeTruthy();
  expect(screen.queryByText(/25 m pool/)).toBeNull();
  expect(screen.getByText(/loose fist/)).toBeTruthy();
});

it("keeps recording recovery open after a linked actual arrives", async () => {
  mockConnected = true;
  mockId = mockSession.id;
  try {
    const { rerender } = await render(<WorkoutDetailRoute />);
    expect(screen.getByText(/Monday, January 4, 2027/i)).toBeTruthy();
    expect(screen.getByText(/0 sec rest/)).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Record activity" }),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Actual elapsed minutes"),
      "25",
    );
    mockActivities = [
      {
        id: "50000000-0000-4000-8000-000000000001",
        planned_session_id: mockSession.id,
        sport: "bike",
        started_at: "2027-01-04T12:00:00Z",
        time_zone: "UTC",
        elapsed_seconds: 1500,
        distance_meters: null,
        notes: null,
        source: "manual",
      },
    ];
    await rerender(<WorkoutDetailRoute />);
    expect(screen.getByText("Activity recorded")).toBeTruthy();
    expect(screen.getByLabelText("Actual elapsed minutes").props.value).toBe(
      "25",
    );
  } finally {
    mockConnected = false;
    mockId = "demo-swim";
    mockActivities = [];
  }
});

it("shows whole pool lengths only when a connected swimmer has a saved pool length", async () => {
  mockConnected = true;
  mockSession = {
    ...ride,
    sport: "swim",
    workout_steps: [
      {
        id: "main",
        label: "Swim set",
        distanceMeters: 100,
        repeats: 3,
        instruction: "Swim at a comfortable effort.",
      },
    ],
  };
  mockId = mockSession.id;
  try {
    const { rerender } = await render(
      <ProfileProvider
        settings={{ time_zone: "America/Chicago", pool_length_m: 50 }}
      >
        <WorkoutDetailRoute />
      </ProfileProvider>,
    );
    expect(screen.getByText("3 × 100 m · 2 lengths each")).toBeTruthy();
    await rerender(
      <ProfileProvider
        settings={{ time_zone: "America/Chicago", pool_length_m: null }}
      >
        <WorkoutDetailRoute />
      </ProfileProvider>,
    );
    expect(screen.getByText("3 × 100 m")).toBeTruthy();
    expect(screen.queryByText(/lengths each/)).toBeNull();
  } finally {
    mockConnected = false;
    mockId = "demo-swim";
    mockSession = ride;
  }
});

it("shows an instruction-only step rest cue even without a distance or duration", async () => {
  mockConnected = true;
  mockSession = {
    ...ride,
    workout_steps: [
      {
        id: "rest-cue",
        label: "Settle and recover",
        instruction: "Pause before starting the next block.",
        restSeconds: 15,
      },
    ],
  };
  mockId = mockSession.id;
  try {
    await render(<WorkoutDetailRoute />);
    expect(screen.getByText(/15 sec rest/)).toBeTruthy();
    expect(
      screen.getByText("Pause before starting the next block."),
    ).toBeTruthy();
  } finally {
    mockConnected = false;
    mockId = "demo-swim";
    mockSession = ride;
  }
});

it("loads a benchmark only on request and keeps workout instructions and reference separate", async () => {
  mockConnected = true;
  mockId = ride.id;
  mockLatestBenchmark.mockResolvedValue({
    id: "2f000000-0000-4000-8000-000000000001",
    kind: "bike",
    ftpWatts: 205,
    createdAt: "2027-01-01T00:00:00Z",
    observedOn: localDateSchema.parse(todayInZone(ride.time_zone)),
  });
  try {
    await render(<WorkoutDetailRoute />);
    expect(mockLatestBenchmark).not.toHaveBeenCalled();
    await fireEvent.press(
      screen.getByRole("button", { name: "Show benchmark reference" }),
    );
    expect(await screen.findByText(/205/)).toBeTruthy();
    expect(screen.getByText("Recorded test result for context.")).toBeTruthy();
    expect(screen.getByText("Follow your prescribed effort.")).toBeTruthy();
    expect(mockLatestBenchmark).toHaveBeenCalledTimes(1);
    expect(mockLatestBenchmark).toHaveBeenCalledWith(
      "bike",
      todayInZone(ride.time_zone),
    );
  } finally {
    mockConnected = false;
    mockId = "demo-swim";
    mockLatestBenchmark.mockReset();
  }
});
