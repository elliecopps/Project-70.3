import {
  trainingAccessOn,
  workTripInputSchema,
  type Availability,
  type WorkTrip,
} from "../availability/model";
import { localDateSchema, shiftDate } from "../planner/schema";
import type { Sport } from "../training/model";

export type InitialBlockWorkout = {
  id: string;
  sport: Sport;
  totalMinutes: number;
  hard: boolean;
  priority: number;
};
export type InitialBlockDay = {
  date: string;
  /** null means not confirmed; zero is a confirmed rest/no-capacity day. */
  minutes: number | null;
  sports: readonly Sport[];
};
export type InitialBlockInput = {
  weekStart: string;
  workouts: readonly InitialBlockWorkout[];
  days: readonly InitialBlockDay[];
  commitments: readonly {
    date: string;
    hard: boolean;
    totalMinutes?: number | null;
  }[];
  availability: Availability;
  trips: readonly WorkTrip[];
  searchLimit?: number;
};
export type InitialBlockResult =
  | {
      status: "placed";
      placements: { workoutId: string; date: string }[];
      explored: number;
    }
  | { status: "impossible"; reason: string; explored: number }
  | { status: "unknown"; reason: string; explored: number };

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const weekday = (date: string) =>
  new Date(`${date}T12:00:00Z`).getUTCDay() || 7;

/** Bounded date-only placement search for synthetic initial-block rehearsal.
 * Pure preview calculation: it neither authors workouts nor writes calendars. */
export function placeInitialBlock(
  input: InitialBlockInput,
): InitialBlockResult {
  const limit = input.searchLimit ?? 20_000;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100_000)
    return {
      status: "unknown",
      reason: "The search bound is invalid.",
      explored: 0,
    };
  if (!localDateSchema.safeParse(input.weekStart).success)
    return {
      status: "unknown",
      reason: "The block start date is invalid.",
      explored: 0,
    };
  if (
    input.trips.some(
      ({ starts_on, ends_on, pool_access, bike_access }) =>
        !workTripInputSchema.safeParse({
          starts_on,
          ends_on,
          pool_access,
          bike_access,
        }).success,
    )
  )
    return {
      status: "unknown",
      reason: "A work trip has invalid or reversed dates.",
      explored: 0,
    };
  const dates = Array.from({ length: 7 }, (_, index) =>
    shiftDate(input.weekStart, index),
  );
  const dateSet = new Set(dates);
  const byDate = new Map<string, InitialBlockDay>();
  for (const day of input.days) {
    if (
      !dateSet.has(day.date) ||
      byDate.has(day.date) ||
      (day.minutes !== null &&
        (!Number.isSafeInteger(day.minutes) ||
          day.minutes < 0 ||
          day.minutes > 1440))
    )
      return {
        status: "unknown",
        reason: "Daily capacity data is invalid or duplicated.",
        explored: 0,
      };
    byDate.set(day.date, day);
  }
  if (
    input.workouts.length > 64 ||
    input.workouts.some(
      (w) =>
        !w.id.trim() ||
        !Number.isSafeInteger(w.totalMinutes) ||
        w.totalMinutes < 1 ||
        w.totalMinutes > 1440 ||
        !Number.isFinite(w.priority),
    ) ||
    new Set(input.workouts.map((w) => w.id)).size !== input.workouts.length
  )
    return {
      status: "unknown",
      reason: "Workout inputs are invalid or duplicated.",
      explored: 0,
    };
  const commitments = new Map<
    string,
    { hard: boolean; minutes: number | null }
  >();
  for (const item of input.commitments) {
    if (!localDateSchema.safeParse(item.date).success)
      return {
        status: "unknown",
        reason: "A commitment date is invalid.",
        explored: 0,
      };
    if (
      item.totalMinutes !== undefined &&
      item.totalMinutes !== null &&
      (!Number.isSafeInteger(item.totalMinutes) ||
        item.totalMinutes < 0 ||
        item.totalMinutes > 1440)
    )
      return {
        status: "unknown",
        reason: "A commitment duration is invalid.",
        explored: 0,
      };
    const existing = commitments.get(item.date);
    commitments.set(item.date, {
      hard: (existing?.hard ?? false) || item.hard,
      minutes:
        item.totalMinutes === undefined ||
        item.totalMinutes === null ||
        existing?.minutes === null
          ? null
          : (existing?.minutes ?? 0) + item.totalMinutes,
    });
  }
  const spacing = input.availability.hard_workout_spacing_days;
  if (
    spacing !== null &&
    (!Number.isSafeInteger(spacing) || spacing < 0 || spacing > 6)
  )
    return {
      status: "unknown",
      reason: "Hard workout spacing is invalid.",
      explored: 0,
    };
  const existingHard = [...commitments]
    .filter(([, value]) => value.hard)
    .map(([date]) => date);
  const proposedHardCount = input.workouts.filter((w) => w.hard).length;
  if (
    spacing === null &&
    proposedHardCount > 0 &&
    existingHard.length + proposedHardCount > 1
  )
    return {
      status: "unknown",
      reason: "Confirm full days between multiple hard workouts.",
      explored: 0,
    };

  const fixedDates = new Set(
    [...commitments]
      .filter(([, value]) => value.minutes === null)
      .map(([date]) => date),
  );
  const committedMinutes = new Map(
    [...commitments]
      .filter(([, value]) => value.minutes !== null)
      .map(([date, value]) => [date, value.minutes ?? 0]),
  );
  let accessUncertain = false;
  const restDays = new Set(input.availability.protected_rest_weekdays ?? []);
  const candidates = new Map<string, string[]>();
  for (const workout of input.workouts) {
    const choices = dates.filter((date) => {
      const day = byDate.get(date);
      if (
        !day ||
        day.minutes === null ||
        !day.sports.includes(workout.sport) ||
        fixedDates.has(date) ||
        restDays.has(weekday(date))
      )
        return false;
      if (
        day.minutes - (committedMinutes.get(date) ?? 0) <
        workout.totalMinutes
      )
        return false;
      const access = trainingAccessOn(date, input.availability, input.trips);
      if (workout.sport === "swim" && access.pool !== "available") {
        if (access.pool === "unknown" || access.pool === "conflicting")
          accessUncertain = true;
        return false;
      }
      if (
        workout.sport === "bike" &&
        access.source === "trip" &&
        access.bike !== "available"
      ) {
        if (access.bike === "unknown" || access.bike === "conflicting")
          accessUncertain = true;
        return false;
      }
      return true;
    });
    candidates.set(workout.id, choices);
  }

  // Fewest candidate dates first; ties preserve stable priority and ID order.
  const ordered = [...input.workouts].sort(
    (a, b) =>
      (candidates.get(a.id)?.length ?? 0) -
        (candidates.get(b.id)?.length ?? 0) ||
      b.priority - a.priority ||
      compare(a.id, b.id),
  );
  const usedMinutes = new Map<string, number>(committedMinutes);
  const hardDates = [...existingHard];
  const assignments = new Map<string, string>();
  let explored = 0;
  let limitHit = false;
  const restSpacingOk = (date: string) =>
    spacing === null ||
    spacing === 0 ||
    hardDates.every(
      (other) =>
        Math.abs(Date.parse(date) - Date.parse(other)) / 86_400_000 > spacing,
    );
  function search(index: number): boolean {
    if (index === ordered.length) return true;
    const workout = ordered[index];
    for (const date of candidates.get(workout.id) ?? []) {
      if (explored >= limit) {
        limitHit = true;
        return false;
      }
      explored += 1;
      const capacity = byDate.get(date)?.minutes;
      if (capacity === undefined || capacity === null) continue;
      const total = (usedMinutes.get(date) ?? 0) + workout.totalMinutes;
      if (total > capacity || (workout.hard && !restSpacingOk(date))) continue;
      usedMinutes.set(date, total);
      assignments.set(workout.id, date);
      if (workout.hard) hardDates.push(date);
      if (search(index + 1)) return true;
      if (workout.hard) hardDates.pop();
      assignments.delete(workout.id);
      if (total === workout.totalMinutes) usedMinutes.delete(date);
      else usedMinutes.set(date, total - workout.totalMinutes);
      if (limitHit) return false;
    }
    return false;
  }
  if (search(0)) {
    const placements = input.workouts.flatMap(({ id }) => {
      const date = assignments.get(id);
      return date === undefined ? [] : [{ workoutId: id, date }];
    });
    if (placements.length !== input.workouts.length)
      return {
        status: "unknown",
        reason: "A complete assignment could not be verified.",
        explored,
      };
    return { status: "placed", explored, placements };
  }
  if (limitHit)
    return {
      status: "unknown",
      reason: "The bounded placement search reached its limit.",
      explored,
    };
  if (
    accessUncertain ||
    input.days.some((day) => dateSet.has(day.date) && day.minutes === null) ||
    dates.some((date) => !byDate.has(date))
  )
    return {
      status: "unknown",
      reason: accessUncertain
        ? "Placement cannot be ruled out while facility access is unknown or conflicting."
        : "Placement cannot be ruled out while one or more daily capacities are unconfirmed.",
      explored,
    };
  return {
    status: "impossible",
    reason:
      "No complete placement fits confirmed daily capacity, access, commitments, rest and hard spacing.",
    explored,
  };
}
