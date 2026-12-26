import { timeZoneSchema } from "../account/model";
import {
  trainingAccessOn,
  type Availability,
  type WorkTrip,
} from "../availability/model";
import { localDateSchema, shiftDate, type SessionRow } from "../planner/schema";

export type WeekSimulationWorkout = Pick<
  SessionRow,
  "id" | "sport" | "scheduled_date" | "scheduled_time" | "time_zone"
> & {
  outcome: "planned" | "completed" | "missed" | "skipped";
  /** Local recording date for completed hard workouts. */
  completedDate?: string;
  /** Larger values are placed first. */
  priority: number;
  hard: boolean;
  fixed: boolean;
};

type Slot = { date: string; time: string | null };
type Candidate = { date: string; time?: string | null };
type Placement = Slot & {
  workoutId: string;
  reason: "fixed" | "kept" | "moved";
};

export type WeekSimulationInput = {
  sourcePlanId: string;
  sourceVersion: number;
  activePlanId: string;
  activeVersion: number;
  weekStart: string;
  weekNumber: number;
  asOfDate: string;
  timeZone: string;
  phase: string;
  workouts: readonly WeekSimulationWorkout[];
  /** Confirmed equipment, availability and timezone-valid local times per workout.
   * The caller resolves clock changes before supplying a slot. The simulation
   * compares local day and time syntax without converting to instants.
   */
  eligible: Readonly<Record<string, readonly Candidate[]>>;
  availability: Availability;
  /** Complete confirmed trips covering the candidate dates. */
  trips: readonly WorkTrip[];
  /** Athlete-entered full days between hard sessions. */
  recoveryHardDaySpacing: number | null;
  safetyHold: boolean;
};

type Issue = { workoutId?: string; reason: string; question?: string };

export type WeekSimulationResult = {
  sourcePlanId: string;
  sourceVersion: number;
  weekStart: string;
  weekNumber: number;
  asOfDate: string;
  timeZone: string;
  phase: string;
  status: "ready" | "defer";
  placements: Placement[];
  historicalIds: string[];
  issues: Issue[];
};

function timeKey(value: string | null) {
  if (value === null) return "";
  const match =
    /^((?:[01]\d|2[0-3]):[0-5]\d)(?::([0-5]\d)(?:\.(\d{1,6}))?)?$/.exec(value);
  if (!match) return null;
  return `${match[1]}:${match[2] ?? "00"}.${(match[3] ?? "").padEnd(6, "0")}`;
}

function sameSlot(left: Slot, right: Slot) {
  return left.date === right.date && timeKey(left.time) === timeKey(right.time);
}

function approvedSlot(workout: WeekSimulationWorkout): Slot {
  return { date: workout.scheduled_date, time: workout.scheduled_time };
}

function checkAccess(
  slot: Slot,
  workout: WeekSimulationWorkout,
  input: WeekSimulationInput,
) {
  const access = trainingAccessOn(slot.date, input.availability, input.trips);
  if (workout.sport === "swim") return access.pool;
  if (workout.sport === "bike" && access.source === "trip") return access.bike;
  return "available";
}

/** A conservative, priority-ordered pass over athlete-confirmed slots. An
 * unplaced workout is unresolved under this pass, not proof of infeasibility.
 * Workout IDs point to the original prescription. This emits scheduling data only.
 */
export function simulateWeek(input: WeekSimulationInput): WeekSimulationResult {
  const result: WeekSimulationResult = {
    sourcePlanId: input.sourcePlanId,
    sourceVersion: input.sourceVersion,
    weekStart: input.weekStart,
    weekNumber: input.weekNumber,
    asOfDate: input.asOfDate,
    timeZone: input.timeZone,
    phase: input.phase,
    status: "ready",
    placements: [],
    historicalIds: [],
    issues: [],
  };
  function defer(reason: string, workoutId?: string, question?: string) {
    result.status = "defer";
    result.issues.push({ reason, workoutId, question });
    return result;
  }

  if (input.safetyHold) {
    return defer(
      "A safety hold is active. Resolve it before drafting placements.",
    );
  }
  if (
    !input.sourcePlanId.trim() ||
    !Number.isSafeInteger(input.sourceVersion) ||
    input.sourceVersion < 1 ||
    input.sourcePlanId !== input.activePlanId ||
    input.sourceVersion !== input.activeVersion
  ) {
    return defer(
      "The active plan changed or could not be verified. Refresh it before drafting.",
    );
  }
  if (
    !localDateSchema.safeParse(input.weekStart).success ||
    !localDateSchema.safeParse(input.asOfDate).success ||
    !timeZoneSchema.safeParse(input.timeZone).success ||
    !input.phase.trim() ||
    !Number.isSafeInteger(input.weekNumber) ||
    input.weekNumber < 1 ||
    input.weekStart <= input.asOfDate
  ) {
    return defer(
      "Confirm a future week, the active phase, and the planning timezone.",
    );
  }
  const spacing = input.recoveryHardDaySpacing;
  if (spacing !== null && (!Number.isSafeInteger(spacing) || spacing < 0)) {
    return defer(
      "Recovery spacing must be a nonnegative whole number of days.",
    );
  }
  const weekEnd = shiftDate(input.weekStart, 6);
  const isReviewDate = (date: string) =>
    localDateSchema.safeParse(date).success &&
    date >= input.weekStart &&
    date <= weekEnd;

  const seen = new Set<string>();
  const planned: WeekSimulationWorkout[] = [];
  const hardDates: string[] = [];
  function withinHardSpacing(date: string) {
    const day = Date.parse(date);
    return (
      spacing !== null &&
      hardDates.some(
        (other) => Math.abs(day - Date.parse(other)) / 86400000 <= spacing,
      )
    );
  }

  const slotsByWorkout = new Map<string, Slot[]>();
  for (const workout of input.workouts) {
    const date = workout.scheduled_date;
    if (
      !workout.id.trim() ||
      seen.has(workout.id) ||
      !localDateSchema.safeParse(date).success ||
      workout.time_zone !== input.timeZone ||
      timeKey(workout.scheduled_time) === null ||
      !Number.isFinite(workout.priority)
    ) {
      return defer(
        "An approved workout has invalid or conflicting scheduling data.",
        workout.id,
      );
    }
    seen.add(workout.id);
    if (workout.outcome !== "planned") {
      if (workout.outcome !== "skipped" && date > input.asOfDate) {
        return defer(
          "A recorded outcome is dated after the review date.",
          workout.id,
        );
      }
      result.historicalIds.push(workout.id);
      if (workout.outcome === "completed" && workout.hard) {
        if (
          !workout.completedDate ||
          !localDateSchema.safeParse(workout.completedDate).success ||
          workout.completedDate > input.asOfDate
        ) {
          return defer(
            "Confirm the recorded date of the previous hard workout.",
            workout.id,
          );
        }
        hardDates.push(workout.completedDate);
      }
      continue;
    }
    if (date <= input.asOfDate) {
      defer(
        "An earlier planned workout needs a confirmed outcome.",
        workout.id,
        "Was the earlier workout completed, missed, or skipped?",
      );
      continue;
    }
    if (!isReviewDate(date)) {
      return defer(
        "A planned workout is outside the requested week.",
        workout.id,
      );
    }
    const candidates = (input.eligible[workout.id] ?? []).map(
      ({ date, time }) => ({
        date,
        time: time ?? null,
      }),
    );
    if (
      candidates.some(
        (slot) => !isReviewDate(slot.date) || timeKey(slot.time) === null,
      )
    ) {
      return defer(
        "Confirm valid eligible slots inside the requested week.",
        workout.id,
      );
    }
    slotsByWorkout.set(workout.id, candidates);
    planned.push(workout);
  }

  const fixed = planned.filter((workout) => workout.fixed);
  const occupiedDays = new Set<string>();
  for (const workout of fixed) {
    const slot = approvedSlot(workout);
    const eligible = slotsByWorkout.get(workout.id) ?? [];
    if (
      !eligible.some((candidate) => sameSlot(slot, candidate)) ||
      checkAccess(slot, workout, input) !== "available"
    ) {
      defer(
        "A fixed workout needs its current slot or equipment access confirmed.",
        workout.id,
        "Should this workout stay fixed or be reviewed?",
      );
    }
    if (
      result.placements.some(
        (other) =>
          other.date === slot.date &&
          (other.time === null || slot.time === null || sameSlot(slot, other)),
      )
    ) {
      defer(
        "Fixed workouts share a start time or have an open time. Confirm their order.",
        workout.id,
      );
    }
    if (workout.hard && withinHardSpacing(slot.date)) {
      defer(
        "A fixed hard workout conflicts with the confirmed recovery spacing.",
        workout.id,
      );
    }
    result.placements.push({ ...slot, workoutId: workout.id, reason: "fixed" });
    occupiedDays.add(slot.date);
    if (workout.hard) hardDates.push(slot.date);
  }

  const movableHardCount = planned.filter(
    (workout) => !workout.fixed && workout.hard,
  ).length;
  if (
    spacing === null &&
    planned.some((workout) => workout.hard) &&
    hardDates.length + movableHardCount > 1
  ) {
    return defer(
      "Hard workout placement needs confirmed recovery spacing.",
      undefined,
      "How many full recovery days should separate hard workouts?",
    );
  }
  if (result.status === "defer") return result;

  const priorityOrder = planned
    .filter((workout) => !workout.fixed)
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  for (const workout of priorityOrder) {
    const original = approvedSlot(workout);
    const candidates = (slotsByWorkout.get(workout.id) ?? []).sort(
      (a, b) =>
        Number(sameSlot(b, original)) - Number(sameSlot(a, original)) ||
        a.date.localeCompare(b.date) ||
        (timeKey(a.time) ?? "").localeCompare(timeKey(b.time) ?? ""),
    );
    const legal = candidates.find(
      (slot) =>
        !occupiedDays.has(slot.date) &&
        checkAccess(slot, workout, input) === "available" &&
        (!workout.hard || !withinHardSpacing(slot.date)),
    );
    if (!legal) {
      const accessMissing =
        candidates.length > 0 &&
        candidates.every(
          (slot) => checkAccess(slot, workout, input) !== "available",
        );
      const access = workout.sport === "swim" ? "pool" : "bike";
      defer(
        accessMissing
          ? `No confirmed ${access} access in the eligible slots.`
          : "The priority pass found no placement in the confirmed slots.",
        workout.id,
        accessMissing
          ? `Which eligible slot has ${access} access?`
          : "Can you confirm another slot or defer this workout?",
      );
      continue;
    }
    const kept = sameSlot(legal, original);
    const slot = kept ? original : legal;
    result.placements.push({
      ...slot,
      workoutId: workout.id,
      reason: kept ? "kept" : "moved",
    });
    occupiedDays.add(slot.date);
    if (workout.hard) hardDates.push(slot.date);
  }
  return result;
}
