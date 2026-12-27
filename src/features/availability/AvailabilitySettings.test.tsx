import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { AvailabilitySettings } from "./AvailabilitySettings";

const mockLoad = jest.fn();
const mockSave = jest.fn();
const mockSaveAvailability = jest.fn();
const mockFind = jest.fn();
const mockDelete = jest.fn();
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: "athlete" } } }),
}));
jest.mock("./repository", () => ({
  loadAvailability: () => mockLoad(),
  saveAvailability: (...args: unknown[]) => mockSaveAvailability(...args),
  saveWorkTrip: (...args: unknown[]) => mockSave(...args),
  findSavedWorkTrip: (...args: unknown[]) => mockFind(...args),
  deleteWorkTrip: (...args: unknown[]) => mockDelete(...args),
}));

const previousRevision = "2027-03-01T12:00:00Z";
const latestRevision = "2027-03-01T13:00:00Z";

beforeEach(() => {
  jest.resetAllMocks();
  mockSaveAvailability.mockResolvedValue(latestRevision);
  mockLoad.mockResolvedValue({
    settingsRevision: previousRevision,
    settings: {
      pool_weekdays: [1, 6],
      work_trip_pool_access: false,
      work_trip_bike_access: false,
      share_with_coach: false,
      hard_workout_spacing_days: null,
      protected_rest_weekdays: null,
    },
    trips: [],
    hasMoreTrips: false,
    timeZone: "UTC",
  });
});

it("saves confirmed recurring spacing and rest weekdays with availability", async () => {
  await render(
    <AvailabilitySettings
      tripMessage={null}
      clearTripMessage={() => undefined}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Manage availability" }),
  );
  await fireEvent.changeText(
    screen.getByLabelText(
      "Full days between hard workouts (0–6, blank unknown)",
    ),
    "0",
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Protected rest: Sunday" }),
  );
  expect(
    screen.getByRole("button", { name: "Protected rest days unknown" }),
  ).not.toBeSelected();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save availability defaults" }),
  );
  expect(mockSaveAvailability).toHaveBeenCalledWith(
    "athlete",
    {
      pool_weekdays: [1, 6],
      work_trip_pool_access: false,
      work_trip_bike_access: false,
      share_with_coach: false,
      hard_workout_spacing_days: 0,
      protected_rest_weekdays: [7],
    },
    previousRevision,
  );
});

it("requires reloading stale settings before saving again", async () => {
  const latest = await mockLoad();
  mockLoad
    .mockResolvedValueOnce({
      ...latest,
      settings: { ...latest.settings, share_with_coach: true },
    })
    .mockResolvedValueOnce({ ...latest, settingsRevision: latestRevision });
  mockSaveAvailability.mockResolvedValueOnce(null);

  await render(
    <AvailabilitySettings tripMessage={null} clearTripMessage={jest.fn()} />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Manage availability" }),
  );
  expect(screen.getByText(/Currently saved: sharing on/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Protected rest: Sunday" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Save availability defaults" }),
  );
  expect(
    screen.getByRole("button", { name: "Save availability defaults" }),
  ).toBeDisabled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Reload availability defaults" }),
  );
  expect(await screen.findByText(/Currently saved: sharing off/)).toBeTruthy();
  await fireEvent.press(
    screen.getByRole("button", { name: "Save availability defaults" }),
  );
  expect(mockSaveAvailability).toHaveBeenLastCalledWith(
    "athlete",
    expect.objectContaining({ share_with_coach: false }),
    latestRevision,
  );
});

it("reconciles a saved work trip after an uncertain response", async () => {
  const trip = {
    id: "trip",
    starts_on: "2027-03-02",
    ends_on: "2027-03-04",
    pool_access: false,
    bike_access: false,
  };
  mockSave.mockRejectedValue(
    new Error("Could not confirm that your work trip was saved."),
  );
  mockFind.mockResolvedValue(trip);
  function Confirmation() {
    const [message, setMessage] = useState<{
      text: string;
      messageAt: number;
    } | null>({
      text: "Work trip 2027-03-02 to 2027-03-04.",
      messageAt: Date.parse("2027-02-28T12:00:00Z"),
    });
    return (
      <AvailabilitySettings
        tripMessage={message}
        clearTripMessage={() => setMessage(null)}
      />
    );
  }
  await render(<Confirmation />);
  await fireEvent.press(
    await screen.findByRole("button", { name: "Save work trip" }),
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Check for saved trip" }),
  );
  expect(await screen.findByText("2027-03-02 to 2027-03-04")).toBeTruthy();
  expect(mockSave).toHaveBeenCalledTimes(1);
});

it("uses saved work trip defaults and saves only upon confirmation", async () => {
  const message = {
    messageAt: Date.parse("2027-02-28T12:00:00Z"),
    text: "I'm away for work 2027-03-02 to 2027-03-04.",
  };
  const trip = {
    starts_on: "2027-03-02",
    ends_on: "2027-03-04",
    pool_access: false,
    bike_access: true,
  };
  mockSave.mockResolvedValue({ id: "trip", ...trip });
  function Confirmation() {
    const [draft, setDraft] = useState<typeof message | null>(message);
    return (
      <AvailabilitySettings
        tripMessage={draft}
        clearTripMessage={() => setDraft(null)}
      />
    );
  }
  await render(<Confirmation />);

  expect(
    (await screen.findByLabelText("First day (YYYY-MM-DD)")).props.value,
  ).toBe("2027-03-02");
  expect(
    screen.getByRole("button", { name: "Trip pool: Unavailable" }),
  ).toBeSelected();
  expect(
    screen.getByRole("button", { name: "Trip bike: Unavailable" }),
  ).toBeSelected();
  expect(mockSave).not.toHaveBeenCalled();
  await fireEvent.press(
    screen.getByRole("button", { name: "Trip bike: Available" }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save work trip" }));

  expect(mockSave).toHaveBeenCalledWith("athlete", trip);
  expect(await screen.findByText("2027-03-02 to 2027-03-04")).toBeTruthy();
});

it("previews saved pool access by local calendar date", async () => {
  await render(
    <AvailabilitySettings
      tripMessage={null}
      clearTripMessage={() => undefined}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Manage availability" }),
  );
  const date = screen.getByLabelText(
    "Check saved access on a date (YYYY-MM-DD)",
  );
  await fireEvent.changeText(date, "2027-03-15");
  expect(
    screen.getByText(/Usual availability · Pool: available · Bike: unknown/),
  ).toBeTruthy();
  await fireEvent.changeText(date, "2027-03-16");
  expect(
    screen.getByText(/Usual availability · Pool: unavailable · Bike: unknown/),
  ).toBeTruthy();
});

it("withholds a date check after removing a trip from a partial list", async () => {
  const initial = await mockLoad();
  const trip = {
    id: "trip",
    starts_on: "2027-03-02",
    ends_on: "2027-03-04",
    pool_access: false,
    bike_access: false,
  };
  mockLoad.mockResolvedValueOnce({
    ...initial,
    trips: [trip],
    hasMoreTrips: true,
  });
  mockDelete.mockResolvedValue(undefined);
  await render(
    <AvailabilitySettings
      tripMessage={null}
      clearTripMessage={() => undefined}
    />,
  );
  await fireEvent.press(
    await screen.findByRole("button", { name: "Manage availability" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Pool days unspecified" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Remove work trip" }),
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Confirm trip removal" }),
  );
  expect(mockDelete).toHaveBeenCalledWith("trip");
  expect(
    screen.getByText(/Date checks require the full trip history/),
  ).toBeTruthy();
  expect(screen.queryByLabelText(/Check saved access on a date/)).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Refresh trips" }));
  expect(
    await screen.findByLabelText(/Check saved access on a date/),
  ).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Pool days unspecified" }),
  ).toBeSelected();
});
