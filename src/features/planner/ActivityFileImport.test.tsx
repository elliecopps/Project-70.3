import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { ActivityFileImport } from "./ActivityFileImport";
import {
  type Activity,
  ImportedActivityLinkError,
  linkActivityToSession,
  recordImportedActivity,
  updateActivityFeedback,
} from "./activities";
import { readActivityFile } from "./activityFile";

const mockSetActivity = jest.fn();
const mockActivities: Activity[] = [];
const mockReload = jest.fn();
const mockSessions = [
  {
    id: "planned-1",
    title: "Easy run",
    sport: "run",
    scheduled_date: "2027-01-05",
    scheduled_time: "09:00:00",
    time_zone: "UTC",
    status: "planned",
  },
];
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({
    setActivity: mockSetActivity,
    sessions: mockSessions,
    activities: mockActivities,
    reload: mockReload,
  }),
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("./activityFile", () => ({ readActivityFile: jest.fn() }));
jest.mock("./activities", () => ({
  activityInputSchema: { parse: (value: unknown) => value },
  recordImportedActivity: jest.fn(),
  ImportedActivityLinkError:
    jest.requireActual("./activities").ImportedActivityLinkError,
  linkActivityToSession: jest.fn(),
  updateActivityFeedback: jest.fn(),
  matchingPlannedSessions: (sessions: typeof mockSessions) => sessions,
}));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
const readAsset = jest.mocked(readActivityFile);
const saveActivity = jest.mocked(recordImportedActivity);
const saveFeedback = jest.mocked(updateActivityFeedback);
const linkActivity = jest.mocked(linkActivityToSession);

beforeEach(() => {
  jest.clearAllMocks();
  mockActivities.splice(0);
  mockSetActivity.mockImplementation((activity: Activity) => {
    const index = mockActivities.findIndex(({ id }) => id === activity.id);
    if (index >= 0) mockActivities[index] = activity;
    else mockActivities.push(activity);
  });
});

it.each(["tcx", "fit"] as const)(
  "previews a selected %s summary and confirms its Calendar match",
  async (source) => {
    saveActivity.mockClear();
    mockSessions.splice(0, mockSessions.length, {
      id: "planned-1",
      title: "Easy run",
      sport: "run",
      scheduled_date: "2027-01-05",
      scheduled_time: "09:00:00",
      time_zone: "UTC",
      status: "planned",
    });
    picker.mockResolvedValue({
      canceled: false,
      assets: [
        {
          name: `session.${source}`,
          uri: `file:///session.${source}`,
          lastModified: 0,
        },
      ],
    });
    readAsset.mockResolvedValue({
      source,
      sport: "run",
      startedAt: "2027-01-05T09:00:00-06:00",
      elapsedSeconds: 601,
      distanceMeters: null,
    });
    const saved = {
      id: "50000000-0000-4000-8000-000000000005",
      planned_session_id: "planned-1",
      sport: "run",
      started_at: "2027-01-05T09:00:00-06:00",
      time_zone: "UTC",
      elapsed_seconds: 601,
      distance_meters: null,
      notes: null,
      source,
    };
    saveActivity.mockResolvedValue({
      activity: saved as never,
      outcome: "saved",
    });

    await render(<ActivityFileImport />);
    await fireEvent.press(screen.getByText("Choose FIT or TCX file"));
    await screen.findByText("Started: 2027-01-05T09:00:00-06:00");
    expect(screen.getByText("Distance: Unknown")).toBeTruthy();
    expect(
      screen.getByText(
        source === "fit"
          ? /Elapsed time including pauses/
          : /Recorded time from laps/,
      ),
    ).toBeTruthy();
    expect(saveActivity).not.toHaveBeenCalled();
    expect(screen.getByText(/Calendar match/)).toBeTruthy();
    expect(screen.getByText(/Easy run/)).toBeTruthy();
    expect(
      screen.getByText("Save as unplanned activity to Progress"),
    ).toBeTruthy();
    await fireEvent.press(screen.getByText(/Easy run/));
    expect(
      screen.getByText("Save as unplanned activity to Progress"),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByText("Confirm match and save to Calendar and Progress"),
    );
    await waitFor(() => expect(saveActivity).toHaveBeenCalledTimes(1));
    expect(saveActivity.mock.calls[0][0]).toMatchObject({
      planned_session_id: "planned-1",
      source,
      elapsed_seconds: 601,
      distance_meters: null,
      started_at: "2027-01-05T09:00:00-06:00",
    });
    expect(mockSetActivity).toHaveBeenCalledWith(saved);
    expect(
      screen.getByText(/linked to Easy run in Calendar and saved in Progress/),
    ).toBeTruthy();
    expect(screen.queryByText("How tired did you feel?")).toBeNull();
    if (source === "tcx") {
      saveFeedback.mockResolvedValue({
        ...(saved as Activity),
        reported_fatigue: "usual",
      });
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Add feedback for imported activity",
        }),
      );
      await fireEvent.press(
        await screen.findByRole("button", { name: "Usual fatigue" }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Save workout feedback" }),
      );
      expect(await screen.findByText("Workout feedback saved.")).toBeTruthy();
      expect(saveFeedback).toHaveBeenCalledWith(
        saved.id,
        expect.objectContaining({ reported_fatigue: "usual" }),
        expect.objectContaining({ reported_fatigue: null }),
      );
    }
  },
);

it("lets the athlete save explicitly as unplanned when there is no match", async () => {
  mockSessions.splice(0);
  picker.mockResolvedValue({
    canceled: false,
    assets: [
      { name: "session.tcx", uri: "file:///session.tcx", lastModified: 0 },
    ],
  });
  readAsset.mockResolvedValue({
    source: "tcx",
    sport: "run",
    startedAt: "2027-01-05T09:00:00-06:00",
    elapsedSeconds: 601,
    distanceMeters: null,
  });
  saveActivity.mockResolvedValue({
    activity: { id: "activity-1", planned_session_id: null } as never,
    outcome: "saved",
  });
  await render(<ActivityFileImport />);
  await fireEvent.press(screen.getByText("Choose FIT or TCX file"));
  await screen.findByText(
    "No planned workout matches this sport and local date.",
  );
  await fireEvent.press(
    screen.getByText("Save as unplanned activity to Progress"),
  );
  await waitFor(() => expect(saveActivity).toHaveBeenCalledTimes(1));
  expect(saveActivity.mock.calls[0][0]).toMatchObject({
    planned_session_id: null,
  });
  expect(
    screen.getByText(/saved as an unplanned activity in Progress/),
  ).toBeTruthy();
});

it("recovers an uncertain match by retrying only the link already reviewed", async () => {
  mockSessions.splice(0, mockSessions.length, {
    id: "planned-1",
    title: "Easy run",
    sport: "run",
    scheduled_date: "2027-01-05",
    scheduled_time: "09:00:00",
    time_zone: "UTC",
    status: "planned",
  });
  picker.mockResolvedValue({
    canceled: false,
    assets: [{ name: "ride.fit", uri: "file:///ride.fit", lastModified: 0 }],
  });
  readAsset.mockResolvedValue({
    source: "fit",
    sport: "run",
    startedAt: "2027-01-05T09:00:00Z",
    elapsedSeconds: 600,
    distanceMeters: null,
  });
  const saved: Activity = {
    id: "50000000-0000-4000-8000-000000000005",
    planned_session_id: null,
    source: "fit",
    sport: "run",
    started_at: "2027-01-05T09:00:00Z",
    elapsed_seconds: 600,
    distance_meters: null,
    time_zone: "UTC",
    notes: null,
  };
  saveActivity.mockRejectedValueOnce(
    new ImportedActivityLinkError(saved, "planned-1"),
  );
  linkActivity.mockResolvedValueOnce({
    ...saved,
    planned_session_id: "planned-1",
  });
  await render(<ActivityFileImport />);
  await fireEvent.press(screen.getByText("Choose FIT or TCX file"));
  await fireEvent.press(
    await screen.findByRole("button", { name: /Easy run/ }),
  );
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Confirm match and save to Calendar and Progress",
    }),
  );
  expect(
    await screen.findByText(
      /Activity saved in Progress, but its Calendar match/,
    ),
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Easy run/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel import" })).toBeNull();
  await fireEvent.press(
    screen.getByRole("button", {
      name: "Retry Calendar match for saved activity",
    }),
  );
  expect(
    await screen.findByText(
      /linked to Easy run in Calendar and saved in Progress/,
    ),
  ).toBeTruthy();
  expect(saveActivity).toHaveBeenCalledTimes(1);
  expect(linkActivity).toHaveBeenCalledWith(saved.id, "planned-1");
});
