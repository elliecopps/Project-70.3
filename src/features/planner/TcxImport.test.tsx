import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react-native";
import * as DocumentPicker from "expo-document-picker";
import { TcxImport } from "./TcxImport";
import { recordImportedActivity } from "./activities";
import { readTcxAsset } from "./tcxFile";

const mockSetActivity = jest.fn();
jest.mock("./PlannerProvider", () => ({
  usePlanner: () => ({ setActivity: mockSetActivity }),
}));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("./tcxFile", () => ({ readTcxAsset: jest.fn() }));
jest.mock("./activities", () => ({
  activityInputSchema: { parse: (value: unknown) => value },
  recordImportedActivity: jest.fn(),
}));

const picker = jest.mocked(DocumentPicker.getDocumentAsync);
const readAsset = jest.mocked(readTcxAsset);
const saveActivity = jest.mocked(recordImportedActivity);

it("previews a selected summary and saves it as an unlinked TCX actual", async () => {
  picker.mockResolvedValue({
    canceled: false,
    assets: [
      {
        name: "session.tcx",
        uri: "file:///session.tcx",
        lastModified: 0,
      },
    ],
  });
  readAsset.mockResolvedValue({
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
    source: "tcx",
  };
  saveActivity.mockResolvedValue({
    activity: saved as never,
    outcome: "saved",
  });

  await render(<TcxImport />);
  await fireEvent.press(screen.getByText("Choose TCX file"));
  await screen.findByText("Started: 2027-01-05T09:00:00-06:00");
  expect(screen.getByText("Distance: Unknown")).toBeTruthy();
  await fireEvent.press(screen.getByText("Save reviewed activity"));
  await waitFor(() => expect(saveActivity).toHaveBeenCalledTimes(1));
  expect(saveActivity.mock.calls[0][0]).toMatchObject({
    planned_session_id: null,
    source: "tcx",
    elapsed_seconds: 601,
    distance_meters: null,
    started_at: "2027-01-05T09:00:00-06:00",
  });
  expect(mockSetActivity).toHaveBeenCalledWith(saved);
});
