import { calendarDateAtPoint, clipCalendarDropBounds } from "./calendarDrop";

const targets = [
  { date: "2027-01-04", left: 10, top: 20, width: 48, height: 64 },
  { date: "2027-01-05", left: 64, top: 20, width: 48, height: 64 },
];

it("accepts a point inside a visible date target", () => {
  expect(calendarDateAtPoint(targets, 70, 40)).toBe("2027-01-05");
});

it("rejects points outside eligible dates", () => {
  expect(calendarDateAtPoint(targets, 130, 40)).toBeNull();
  expect(calendarDateAtPoint(targets, 20, 100)).toBeNull();
});

it("clips a partially visible strip date to the scroll viewport", () => {
  const clipped = clipCalendarDropBounds(
    { date: "2027-01-04", left: 10, top: 20, width: 48, height: 64 },
    { left: 30, top: 10, width: 100, height: 80 },
  );
  expect(clipped).toEqual({
    date: "2027-01-04",
    left: 30,
    top: 20,
    width: 28,
    height: 64,
  });
  expect(calendarDateAtPoint(clipped ? [clipped] : [], 20, 40)).toBeNull();
  expect(calendarDateAtPoint(clipped ? [clipped] : [], 31, 40)).toBe(
    "2027-01-04",
  );
});

it("ignores a date fully outside the strip viewport", () => {
  expect(
    clipCalendarDropBounds(
      { date: "2027-01-04", left: 10, top: 20, width: 48, height: 64 },
      { left: 60, top: 10, width: 100, height: 80 },
    ),
  ).toBeNull();
});
