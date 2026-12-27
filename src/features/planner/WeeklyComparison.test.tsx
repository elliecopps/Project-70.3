import { fireEvent, render, screen } from "@testing-library/react-native";
import {
  comparisonBarGeometry,
  formatDistance,
  formatDuration,
  WeeklyComparison,
} from "./WeeklyComparison";
import { Activity } from "./activities";
import { usePlanner } from "./PlannerProvider";
import { SessionRow } from "./schema";
import { ProfileProvider } from "../account/ProfileContext";

jest.mock("./PlannerProvider", () => ({ usePlanner: jest.fn() }));
beforeEach(() => jest.useFakeTimers().setSystemTime(new Date(2027, 0, 5, 12)));
afterEach(() => jest.useRealTimers());

const session: SessionRow = {
  id: "40000000-0000-4000-8000-000000000004",
  title: "Planned swim",
  sport: "swim",
  scheduled_date: "2027-01-04",
  scheduled_time: "07:00",
  time_zone: "UTC",
  status: "planned",
  workout_steps: [
    {
      id: "main",
      label: "Main",
      instruction: "Steady",
      distanceMeters: 1000,
      durationMinutes: 30,
    },
  ],
};
const activity: Activity = {
  id: "50000000-0000-4000-8000-000000000005",
  planned_session_id: null,
  sport: "swim",
  started_at: new Date(2027, 0, 5, 12).toISOString(),
  time_zone: "UTC",
  elapsed_seconds: 2700,
  distance_meters: null,
  notes: null,
  source: "manual",
  reported_fatigue: null,
  reported_pace_target: null,
};

function provide(sessions: SessionRow[], activities: Activity[]) {
  jest.mocked(usePlanner).mockReturnValue({
    sessions,
    activities,
    goal: null,
    loading: false,
    error: "",
    reload: async () => undefined,
    setSession: () => undefined,
    setGoal: () => undefined,
    setActivity: () => undefined,
    removeActivity: () => undefined,
  });
}

async function renderComparison(timeZone = "UTC") {
  return render(
    <ProfileProvider settings={{ time_zone: timeZone, pool_length_m: null }}>
      <WeeklyComparison />
    </ProfileProvider>,
  );
}

it("shows zero plans explicitly and lets recorded volume pass the plan marker", async () => {
  provide([session], [{ ...activity, distance_meters: 1500 }]);
  await renderComparison();

  expect(
    screen.getByLabelText("swim: 45 min recorded, 30 min planned"),
  ).toBeTruthy();
  expect(screen.getAllByLabelText(/No workouts planned/)).toHaveLength(3);
  await fireEvent.press(screen.getByRole("button", { name: "Distance" }));
  expect(
    screen.getByLabelText(
      "swim: 1,500 m known distance recorded, 1,000 m planned",
    ),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Count" }));
  expect(
    screen.getByLabelText("swim: 1 activity recorded, 1 workout planned"),
  ).toBeTruthy();
});

it("labels unknown distances without treating missing values as zero", async () => {
  provide([], [activity]);
  await renderComparison();
  await fireEvent.press(screen.getByRole("button", { name: "Distance" }));

  expect(
    screen.getByLabelText(
      /swim: No distance recorded, No workouts planned\. 1 recorded activity has unknown distance/,
    ),
  ).toBeTruthy();
  expect(screen.getAllByLabelText(/No workouts planned/)).toHaveLength(4);
});

it("keeps actual widths below, equal to, or beyond the plan marker accurately", () => {
  expect(comparisonBarGeometry(50, 100)).toEqual({
    actualPercent: 40,
    planPercent: 80,
  });
  expect(comparisonBarGeometry(100, 100)).toEqual({
    actualPercent: 80,
    planPercent: 80,
  });
  expect(comparisonBarGeometry(200, 100)).toEqual({
    actualPercent: 100,
    planPercent: 50,
  });
  expect(comparisonBarGeometry(0, 0)).toEqual({
    actualPercent: 0,
    planPercent: null,
  });
});

it("keeps small recorded values visible without floating point noise", () => {
  expect(formatDistance(0.3, "bike")).toBe("0.3 m");
  expect(formatDistance(0.003, "run")).toBe("<0.01 m");
  expect(formatDistance(1000, "bike")).toBe("1.000 km");
  expect(formatDuration(16.2)).toBe("16.2 sec");
  expect(formatDuration(0.01)).toBe("<0.1 sec");
});

it("uses confirmed matches, distinguishes skipped sessions, and shows recorded time provenance", async () => {
  provide(
    [
      session,
      { ...session, id: "planned-unmatched", title: "Unmatched swim" },
      {
        ...session,
        id: "planned-skipped",
        title: "Skipped swim",
        status: "skipped",
      },
    ],
    [
      { ...activity, source: "tcx", planned_session_id: session.id },
      { ...activity, id: "unlinked" },
    ],
  );
  await renderComparison();
  expect(
    screen.getByText(
      /Planned swim · Activity linked · 45 min recorded lap time \(TCX\)/,
    ),
  ).toBeTruthy();
  expect(
    screen.getByText(/Unmatched swim · No confirmed activity/),
  ).toBeTruthy();
  expect(screen.getByText(/Skipped swim · Marked skipped/)).toBeTruthy();
  expect(
    screen.getByText("1 unlinked activity is included in the sport totals."),
  ).toBeTruthy();
  expect(
    screen.getByLabelText("swim: 90 min recorded, 60 min planned"),
  ).toBeTruthy();
});

it("shows both a skip and its linked recording when both exist", async () => {
  provide(
    [{ ...session, status: "skipped" }],
    [{ ...activity, source: "fit", planned_session_id: session.id }],
  );
  await renderComparison();
  expect(
    screen.getByText(/Marked skipped · Activity linked · 45 min elapsed/),
  ).toBeTruthy();
  expect(
    screen.getByText(/Recorded time combines FIT elapsed time/),
  ).toBeTruthy();
});

it("uses the athlete timezone when the device is still on Sunday", async () => {
  jest.useFakeTimers().setSystemTime(new Date("2027-01-10T23:30:00Z"));
  provide([], []);
  await renderComparison("Asia/Tokyo");
  expect(screen.getByText("Jan 11 – Jan 17, 2027")).toBeTruthy();
});
