import {
  type Availability,
  type WorkTrip,
} from "../../src/features/availability/model";
import { timeZoneSchema } from "../../src/features/account/model";
import { placeInitialBlock } from "../../src/features/coaching/initialBlockPlacement";
import type { TrainingPhase } from "../../src/features/coaching/trainingPosition";
import {
  localDateSchema,
  mondayOf,
  shiftDate,
  stepsSchema,
} from "../../src/features/planner/schema";
import type { Sport, WorkoutStep } from "../../src/features/training/model";

type TemplateWorkout = {
  id: string;
  sport: Sport;
  purpose: string;
  steps: readonly WorkoutStep[];
  totalMinutes: number;
  hard: boolean;
  priority: number;
};

type Fixture = {
  template: {
    id: string;
    version: number;
    phase: TrainingPhase;
    workouts: readonly TemplateWorkout[];
  };
  weekStart: string;
  asOfDate: string;
  timeZone: string;
  goalDate?: string;
  safety: "clear" | "unknown" | "hold";
  authoringSports: readonly Sport[];
  days: readonly {
    date: string;
    minutes: number | null;
    sports: readonly Sport[];
  }[];
  commitments: readonly {
    date: string;
    hard: boolean;
    totalMinutes?: number | null;
  }[];
  availability: Availability;
  trips: readonly WorkTrip[];
};

type Rehearsal =
  | { status: "defer"; reasons: string[] }
  | {
      status: "review";
      source: { id: string; version: number; phase: TrainingPhase };
      workouts: (TemplateWorkout & { date: string })[];
    };

/** Exercise synthetic initial-plan scenarios only. Real athlete data and writes
 * have no entry point here. Step content and phase are supplied by the fixture. */
export function rehearseInitialBlock(fixture: Fixture): Rehearsal {
  const {
    template,
    weekStart,
    asOfDate,
    timeZone,
    goalDate,
    safety,
    authoringSports,
    days,
    commitments,
    availability,
    trips,
  } = fixture;
  if (safety !== "clear")
    return {
      status: "defer",
      reasons: ["The fixture must supply an explicit clear safety state."],
    };
  if (
    !template.id.trim() ||
    !Number.isSafeInteger(template.version) ||
    template.version < 1 ||
    !timeZoneSchema.safeParse(timeZone).success ||
    !localDateSchema.safeParse(asOfDate).success ||
    !localDateSchema.safeParse(weekStart).success ||
    mondayOf(weekStart) !== weekStart ||
    asOfDate >= weekStart
  )
    return {
      status: "defer",
      reasons: ["Choose a future Monday in the planning timezone."],
    };
  if (
    goalDate &&
    (!localDateSchema.safeParse(goalDate).success ||
      goalDate <= shiftDate(weekStart, 6))
  )
    return {
      status: "defer",
      reasons: [
        "The rehearsal requires a valid goal date after the proposed block.",
      ],
    };

  const disallowed = template.workouts.find(
    ({ sport }) => !authoringSports.includes(sport),
  );
  if (disallowed)
    return {
      status: "defer",
      reasons: [
        `The athlete must opt in before adding a new ${disallowed.sport} workout.`,
      ],
    };
  if (
    !template.workouts.length ||
    template.workouts.some(
      ({ steps, totalMinutes }) =>
        !stepsSchema.safeParse(steps).success ||
        !Number.isInteger(totalMinutes) ||
        totalMinutes < 1 ||
        totalMinutes > 1440,
    )
  )
    return {
      status: "defer",
      reasons: [
        "Each template workout needs valid steps and an explicit total duration.",
      ],
    };

  const spacing = availability.hard_workout_spacing_days;
  const hardCommitments = commitments.filter(({ hard }) => hard);
  if (
    spacing === null &&
    hardCommitments.length &&
    template.workouts.some(({ hard }) => hard)
  )
    return {
      status: "defer",
      reasons: [
        "Confirm full days between hard workouts and existing commitments.",
      ],
    };

  const placement = placeInitialBlock({
    weekStart,
    workouts: template.workouts.map(
      ({ id, sport, hard, priority, totalMinutes }) => ({
        id,
        sport,
        hard,
        priority,
        totalMinutes,
      }),
    ),
    days,
    commitments,
    availability,
    trips,
  });
  if (placement.status !== "placed")
    return {
      status: "defer",
      reasons: [
        placement.status === "impossible"
          ? `The initial block is infeasible: ${placement.reason}`
          : `The initial block needs confirmation: ${placement.reason}`,
      ],
    };

  const placementDates = new Map(
    placement.placements.map(({ workoutId, date }) => [workoutId, date]),
  );
  const workouts = template.workouts.flatMap((workout) => {
    const date = placementDates.get(workout.id);
    return date ? [{ ...workout, date }] : [];
  });
  if (workouts.length !== template.workouts.length)
    return { status: "defer", reasons: ["Some workouts could not be placed."] };
  return {
    status: "review",
    source: {
      id: template.id,
      version: template.version,
      phase: template.phase,
    },
    workouts: workouts.sort((left, right) =>
      left.date.localeCompare(right.date),
    ),
  };
}
