import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import { AvailabilitySettings } from "./AvailabilitySettings";

const mockLoad = jest.fn();
const mockSave = jest.fn();
const mockFind = jest.fn();
jest.mock("../account/AccountProvider", () => ({
  useAccount: () => ({ session: { user: { id: "athlete" } } }),
}));
jest.mock("./repository", () => ({
  loadAvailability: () => mockLoad(),
  saveWorkTrip: (...args: unknown[]) => mockSave(...args),
  findSavedWorkTrip: (...args: unknown[]) => mockFind(...args),
}));

beforeEach(() => {
  jest.resetAllMocks();
  mockLoad.mockResolvedValue({
    settings: {
      pool_weekdays: [1, 6],
      work_trip_pool_access: false,
      work_trip_bike_access: false,
      share_with_coach: false,
    },
    trips: [],
    timeZone: "UTC",
  });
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
