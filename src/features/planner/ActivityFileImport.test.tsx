import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { ActivityFileImport } from "./ActivityFileImport";
import { recordImportedActivity } from "./activities";
import { readActivityFile } from "./activityFile";

const mockSetActivity = jest.fn();
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({ setActivity: mockSetActivity }),
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("./activityFile", () => ({ readActivityFile: jest.fn() }));
jest.mock("./activities", () => ({
  activityInputSchema: { parse: (value: unknown) => value },
  recordImportedActivity: jest.fn(),
}));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
const readAsset = jest.mocked(readActivityFile);
const saveActivity = jest.mocked(recordImportedActivity);

it.each(["tcx", "fit"] as const)(
  "previews a selected %s summary and saves it as an unlinked activity",
  async (source) => {
    saveActivity.mockClear();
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
      planned_session_id: null,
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
    await fireEvent.press(screen.getByText("Save reviewed activity"));
    await waitFor(() => expect(saveActivity).toHaveBeenCalledTimes(1));
    expect(saveActivity.mock.calls[0][0]).toMatchObject({
      planned_session_id: null,
      source,
      elapsed_seconds: 601,
      distance_meters: null,
      started_at: "2027-01-05T09:00:00-06:00",
    });
    expect(mockSetActivity).toHaveBeenCalledWith(saved);
  },
);
