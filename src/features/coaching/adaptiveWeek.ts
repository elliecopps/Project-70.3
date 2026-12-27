import { localDateSchema, mondayOf, shiftDate } from "../planner/schema";
import { timeZoneSchema } from "../account/model";
import {
  buildWeeklyReview,
  weeklyReviewQuestions,
  type WeeklyReview,
  type WeeklyReviewWeek,
} from "./weeklyReview";
import {
  trainingPositionSchema,
  weekNumberAt,
  type TrainingPosition,
} from "./trainingPosition";
import {
  simulateWeek,
  type WeekSimulationInput,
  type WeekSimulationResult,
} from "./weekSimulation";

type SimulationSnapshot = Omit<
  WeekSimulationInput,
  | "activePlanId"
  | "activeVersion"
  | "weekStart"
  | "weekNumber"
  | "asOfDate"
  | "timeZone"
  | "phase"
  | "safetyHold"
>;

export type AdaptiveWeekInput = Readonly<{
  /** Local planning date in timeZone. */
  asOfDate: string;
  timeZone: WeekSimulationInput["timeZone"];
  activePlanId: string;
  activeVersion: number;
  position: TrainingPosition | null;
  expectedPositionUpdatedAt: string | null;
  priorWeekEvidence: WeeklyReviewWeek | null;
  safety: "clear" | "unknown" | "hold";
  simulation: SimulationSnapshot;
}>;

export type AdaptiveWeekResult = Readonly<{
  status: "ready" | "blocked";
  targetWeekStart: string | null;
  targetWeekNumber: number | null;
  phase: string | null;
  review: WeeklyReview | null;
  simulation: WeekSimulationResult | null;
  issues: readonly Readonly<{
    reason: string;
    question?: string;
    evidenceIds?: readonly string[];
  }>[];
}>;

/** Drafts placement of existing sessions. It creates no workout content and writes nothing. */
export function draftAdaptiveWeek(
  input: AdaptiveWeekInput,
): AdaptiveWeekResult {
  const base = {
    status: "blocked" as const,
    targetWeekStart: null,
    targetWeekNumber: null,
    phase: null,
    review: null,
    simulation: null,
  };
  const blocked = (
    reason: string,
    question?: string,
    evidenceIds?: readonly string[],
  ): AdaptiveWeekResult => ({
    ...base,
    issues: [{ reason, question, evidenceIds }],
  });

  if (input.safety !== "clear") {
    return blocked(
      input.safety === "hold"
        ? "A safety hold is active. Resolve it before drafting placements."
        : "Safety status is unknown. Confirm it before drafting placements.",
    );
  }
  if (
    !localDateSchema.safeParse(input.asOfDate).success ||
    !timeZoneSchema.safeParse(input.timeZone).success
  ) {
    return blocked(
      "Confirm the local planning date and planning timezone before drafting.",
    );
  }
  const reviewWeekStart = mondayOf(input.asOfDate);
  if (!localDateSchema.safeParse(reviewWeekStart).success)
    return blocked(
      "The review week falls outside the supported calendar range.",
    );
  const targetWeekStart = shiftDate(reviewWeekStart, 7);
  if (
    !localDateSchema.safeParse(targetWeekStart).success ||
    !localDateSchema.safeParse(shiftDate(targetWeekStart, 6)).success
  ) {
    return blocked(
      "The next plan week falls outside the supported calendar range.",
    );
  }
  const position = input.position;
  if (
    !position ||
    !trainingPositionSchema.safeParse(position).success ||
    position.training_plan_id !== input.activePlanId
  ) {
    return blocked(
      "Confirm the active plan's training position before drafting.",
    );
  }
  if (position.updated_at !== input.expectedPositionUpdatedAt) {
    return blocked(
      "The confirmed training position changed. Refresh it before drafting.",
    );
  }
  if (
    !input.activePlanId.trim() ||
    !Number.isSafeInteger(input.activeVersion) ||
    input.activeVersion < 1 ||
    input.simulation.sourcePlanId !== input.activePlanId ||
    input.simulation.sourceVersion !== input.activeVersion
  ) {
    return blocked("The active plan changed. Refresh it before drafting.");
  }
  const evidence = input.priorWeekEvidence;
  const reviewWeekEnd = shiftDate(reviewWeekStart, 6);
  if (
    !evidence ||
    evidence.weekStart !== reviewWeekStart ||
    evidence.asOfDate !== input.asOfDate ||
    evidence.plannedSessions.some(
      ({ scheduledDate }) =>
        !localDateSchema.safeParse(scheduledDate).success ||
        scheduledDate < reviewWeekStart ||
        scheduledDate > reviewWeekEnd,
    )
  ) {
    return blocked(
      "Fresh explicit evidence for the immediately prior week is required.",
    );
  }
  const review = buildWeeklyReview({ weeks: [evidence] });
  const hasReconciledReport = review.signals.some(
    (signal) =>
      signal.kind === "fatigue_report" ||
      signal.kind === "repeated_fatigue_report" ||
      signal.kind === "pace_target_outcome" ||
      signal.kind === "repeated_pace_target_misses",
  );
  if (!hasReconciledReport) {
    return blocked(
      "A reconciled, usable structured report is required; future planned rows alone are not evidence.",
    );
  }
  const repeated = review.signals.find(
    (signal) =>
      signal.kind === "repeated_fatigue_report" ||
      signal.kind === "repeated_pace_target_misses",
  );
  if (repeated) {
    const question =
      repeated.kind === "repeated_fatigue_report"
        ? weeklyReviewQuestions.repeatedFatigue
        : weeklyReviewQuestions.repeatedPaceMisses;
    return blocked(
      "Repeated feedback needs clarification before placements can be drafted.",
      question,
      repeated.evidenceIds,
    );
  }

  const targetWeekNumber = weekNumberAt(position, targetWeekStart);
  if (targetWeekNumber === null) {
    return blocked("The confirmed position does not cover the next plan week.");
  }
  if (
    !input.simulation.workouts.some(
      (workout) =>
        workout.outcome === "planned" &&
        workout.scheduled_date >= targetWeekStart &&
        workout.scheduled_date <= shiftDate(targetWeekStart, 6),
    )
  ) {
    return blocked(
      "No existing workouts were found for the next plan week. A missing week cannot be cloned.",
    );
  }

  const simulation = simulateWeek({
    ...input.simulation,
    activePlanId: input.activePlanId,
    activeVersion: input.activeVersion,
    asOfDate: input.asOfDate,
    timeZone: input.timeZone,
    phase: position.phase,
    weekStart: targetWeekStart,
    weekNumber: targetWeekNumber,
    safetyHold: false,
    workouts: input.simulation.workouts.map((workout) =>
      workout.sport === "run" ? { ...workout, fixed: true } : workout,
    ),
  });
  if (simulation.status !== "ready") {
    return {
      ...base,
      targetWeekStart,
      targetWeekNumber,
      phase: position.phase,
      review,
      simulation: { ...simulation, placements: [] },
      issues: simulation.issues.map(({ reason, question, workoutId }) => ({
        reason,
        question,
        evidenceIds: workoutId ? [workoutId] : undefined,
      })),
    };
  }
  return {
    status: "ready",
    targetWeekStart,
    targetWeekNumber,
    phase: position.phase,
    review,
    simulation,
    issues: [],
  };
}
