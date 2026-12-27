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
  /** Confirmed equipment, availability and local times per workout. */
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

function localSecond(instant: number, wallClock: Intl.DateTimeFormat) {
  const parts = Object.fromEntries(
    wallClock.formatToParts(instant).map(({ type, value }) => [type, value]),
  );
  return Date.parse(
    `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}Z`,
  );
}

/**
 * Find nearby timezone offsets and count those that round-trip to the desired
 * calendar time. Zero means a clock gap. Two means an ambiguous clock repeat.
 * The wall-clock second is enough to resolve offsets; placements keep the
 * source's original fractional precision.
 */
function hasUniqueLocalStart(slot: Slot, wallClock: Intl.DateTimeFormat) {
  if (slot.time === null) return true;
  const time = timeKey(slot.time);
  if (!time) return false;
  const desired = Date.parse(`${slot.date}T${time.slice(0, 8)}Z`);
  const day = 86_400_000;
  const samples = [desired - day, desired, desired + day];
  const offsets = new Set(
    samples.map((instant) => localSecond(instant, wallClock) - instant),
  );
  return (
    [...offsets].filter(
      (offset) => localSecond(desired - offset, wallClock) === desired,
    ).length === 1
  );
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
  // Callers may pass a current explicit value; otherwise use the saved
  // availability preference, which remains null when the athlete is unsure.
  const spacing =
    input.recoveryHardDaySpacing ??
    input.availability.hard_workout_spacing_days;
  if (
    spacing !== null &&
    (!Number.isSafeInteger(spacing) || spacing < 0 || spacing > 6)
  ) {
    return defer(
      "Recovery spacing must be a whole number from 0 to 6 full days.",
    );
  }
  const wallClock = new Intl.DateTimeFormat("en-GB", {
    timeZone: input.timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const weekEnd = shiftDate(input.weekStart, 6);
  const protectedDays = input.availability.protected_rest_weekdays;
  const isProtectedRestDay = (date: string) => {
    if (!protectedDays?.length) return false;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay() || 7;
    return protectedDays.includes(weekday);
  };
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
      spacing > 0 &&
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
    if (candidates.some((slot) => !hasUniqueLocalStart(slot, wallClock))) {
      return defer(
        "An eligible start time is skipped or repeated by a clock change.",
        workout.id,
        "Can you confirm a different local start time?",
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
    if (isProtectedRestDay(slot.date)) {
      defer(
        "A fixed workout is on a protected rest weekday.",
        workout.id,
        "Should this rest day stay protected or should the workout be reviewed?",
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
        !isProtectedRestDay(slot.date) &&
        checkAccess(slot, workout, input) === "available" &&
        (!workout.hard || !withinHardSpacing(slot.date)),
    );
    if (!legal) {
      const accessMissing =
        candidates.length > 0 &&
        candidates.every(
          (slot) => checkAccess(slot, workout, input) !== "available",
        );
      const protectedRestOnly =
        candidates.length > 0 &&
        candidates.every((slot) => isProtectedRestDay(slot.date));
      const access = workout.sport === "swim" ? "pool" : "bike";
      defer(
        protectedRestOnly
          ? "All confirmed slots fall on protected rest weekdays."
          : accessMissing
            ? `No confirmed ${access} access in the eligible slots.`
            : "The priority pass found no placement in the confirmed slots.",
        workout.id,
        protectedRestOnly
          ? "Can you confirm another slot or change the protected rest weekdays?"
          : accessMissing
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
