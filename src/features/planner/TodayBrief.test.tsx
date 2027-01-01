import { fireEvent, render, screen } from "@testing-library/react-native";
import { TodayBrief, TodayItem } from "./TodayBrief";

const swim: TodayItem = {
  id: "swim",
  title: "Speed & technique",
  sport: "swim",
  summary: "1,500 m",
  scheduledAt: { date: "2027-05-11", timeZone: "UTC" },
  steps: [],
  dateLabel: "Tuesday, May 11",
};
const strength: TodayItem = {
  id: "strength",
  title: "Lower body & core",
  sport: "strength",
  summary: "25 min",
  scheduledAt: { date: "2027-05-11", timeZone: "UTC" },
  steps: [],
  dateLabel: "Tuesday, May 11",
};

it("shows a primary workout, another session, and routes the weekly shortcut to Calendar", async () => {
  const openCalendar = jest.fn();
  await render(
    <TodayBrief
      dateLabel="Tuesday, May 11, 2027"
      next={swim}
      later={[strength]}
      goal={{ name: "Harbor 70.3", date: "2027-07-18", days: 68 }}
      plannedCount={6}
      recordedCount={2}
      onDetail={() => undefined}
      onCalendar={openCalendar}
    />,
  );

  expect(screen.getByRole("button", { name: "View workout" })).toBeTruthy();
  expect(
    screen.getByRole("button", {
      name: "View workout: Lower body & core, Strength, Tuesday, May 11, 25 min",
    }),
  ).toBeTruthy();
  expect(
    screen.getByText("2 activities recorded · 6 workouts planned"),
  ).toBeTruthy();
  expect(screen.getByText("Harbor 70.3")).toBeTruthy();
  expect(screen.queryByText("Tuesday, May 11 · Strength")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: /View Calendar/ }));
  expect(openCalendar).toHaveBeenCalledTimes(1);
});
