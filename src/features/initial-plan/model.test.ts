import {
  calendarWeek,
  guidedMissingInformation,
  resolveReviewWeeks,
  summarizeAvailability,
} from "./model";
import { Availability, emptyAvailability } from "../availability/model";
import { Baseline } from "../baseline/model";

const emptyGuided: Baseline = {
  revision: 1,
  source: "guided",
  planId: null,
  discipline: "triathlon",
  event: null,
  experience: null,
  recentTraining: {},
  authoringSports: [],
};

describe("initial planning review domain", () => {
  it("resolves current and next calendar weeks from the athlete-confirmed anchor", () => {
    const weeks = resolveReviewWeeks("2027-01-06", {
      phase: "build",
      anchor_date: "2026-12-28",
      anchor_week_number: 4,
    });
    expect(weeks).toEqual({
      phase: "build",
      currentWeek: {
        number: 5,
        startDate: "2027-01-04",
        endDate: "2027-01-10",
      },
      nextWeek: { number: 6, startDate: "2027-01-11", endDate: "2027-01-17" },
    });
  });

  it("keeps calendar dates while leaving week number absent without a confirmed anchor", () => {
    expect(calendarWeek("2027-01-04")).toEqual({
      number: null,
      startDate: "2027-01-04",
      endDate: "2027-01-10",
    });
  });

  it("treats reported zeros as present and blank measures as missing", () => {
    const reported: Baseline = {
      ...emptyGuided,
      recentTraining: {
        swim: { sessions: 0 },
        bike: { minutes: 0 },
        run: { distanceMeters: 0 },
      },
    };
    expect(guidedMissingInformation(reported, null, true)).toEqual([
      "training event",
      "training experience",
      "race goal and date",
    ]);
    expect(guidedMissingInformation(emptyGuided, null, false)).toEqual([
      "training event",
      "training experience",
      "race goal and date",
      "recurring training access or travel details",
      "recent swim training measures",
      "recent bike training measures",
      "recent run training measures",
    ]);
  });

  it("renders known recurring access with readable weekday names", () => {
    const access: Availability = {
      ...emptyAvailability,
      pool_weekdays: [2, 6],
      work_trip_pool_access: false,
      protected_rest_weekdays: [7],
    };
    expect(summarizeAvailability(access)).toBe(
      "Pool access: Tuesday, Saturday · Pool access during work trips: no · Protected rest weekdays: Sunday",
    );
  });
});
