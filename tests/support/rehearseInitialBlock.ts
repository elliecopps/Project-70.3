import {
  type Availability,
  type WorkTrip,
} from "../../src/features/availability/model";
import { simulateWeek } from "../../src/features/coaching/weekSimulation";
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
    minutes: number;
    sports: readonly Sport[];
  }[];
  commitments: readonly { date: string; hard: boolean }[];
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

  const simulation = simulateWeek({
    sourcePlanId: template.id,
    sourceVersion: template.version,
    activePlanId: template.id,
    activeVersion: template.version,
    weekStart,
    weekNumber: 1,
    asOfDate,
    timeZone,
    phase: template.phase,
    workouts: template.workouts.map(({ id, sport, hard, priority }) => ({
      id,
      sport,
      hard,
      priority,
      scheduled_date: weekStart,
      scheduled_time: null,
      time_zone: timeZone,
      outcome: "planned",
      fixed: false,
    })),
    eligible: Object.fromEntries(
      template.workouts.map(({ id, sport, totalMinutes, hard }) => [
        id,
        days
          .filter(
            ({ date, minutes, sports }) =>
              minutes >= totalMinutes &&
              sports.includes(sport) &&
              !commitments.some((commitment) => commitment.date === date) &&
              (!hard ||
                spacing === null ||
                !hardCommitments.some(
                  (commitment) =>
                    date >= shiftDate(commitment.date, -spacing) &&
                    date <= shiftDate(commitment.date, spacing),
                )),
          )
          .map(({ date }) => ({ date })),
      ]),
    ),
    availability,
    trips,
    recoveryHardDaySpacing: spacing,
    safetyHold: false,
  });
  if (simulation.status === "defer")
    return {
      status: "defer",
      reasons: simulation.issues.map(({ reason, workoutId }) =>
        workoutId ? `${workoutId}: ${reason}` : reason,
      ),
    };

  const dates = new Map(
    simulation.placements.map(({ workoutId, date }) => [workoutId, date]),
  );
  const workouts = template.workouts.flatMap((workout) => {
    const date = dates.get(workout.id);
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
