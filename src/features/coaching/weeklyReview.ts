/** Structured observations for a weekly review. These inputs must come from
 * logged records or explicit athlete reports; this module never parses notes.
 */
export type WeeklyReviewWeek = Readonly<{
  weekStart: string;
  /** Local calendar date in the review timezone, resolved by the caller. */
  asOfDate: string;
  plannedSessions: readonly Readonly<{
    id: string;
    title?: string;
    sport: string;
    scheduledDate: string;
    asOfDate?: string;
  }>[];
  /** Only explicit reconciliation can mark a planned session completed or missed. */
  outcomes?: readonly Readonly<
    | { plannedSessionId: string; status: "completed"; activityId: string }
    | {
        plannedSessionId: string;
        status: "missed" | "skipped";
        reportId: string;
      }
  >[];
  unlinkedActivities?: readonly Readonly<{ id: string; sport: string }>[];
  fatigueReports?: readonly Readonly<{
    id: string;
    status: "usual" | "unusually_tired" | null;
  }>[];
  paceTargetOutcomes?: readonly Readonly<{
    id: string;
    sport: string;
    outcome: "met" | "missed" | "no_target" | null;
  }>[];
}>;

export type WeeklyReviewInput = Readonly<{
  weeks: readonly WeeklyReviewWeek[];
}>;

export const weeklyReviewQuestions = {
  repeatedFatigue:
    "You reported unusual tiredness more than once. How has your recovery felt, and is anything affecting it?",
  repeatedPaceMisses: (sport: string) =>
    `What affected your ${sport} pace targets in these workouts?`,
} as const;

export type WeeklyReviewSignal = Readonly<{
  kind:
    | "session_status"
    | "fatigue_report"
    | "repeated_fatigue_report"
    | "repeated_pace_target_misses"
    | "pace_target_outcome"
    | "missing_critical_data";
  weekStart: string;
  summary: string;
  evidenceIds: readonly string[];
  sport?: string;
  question?: string;
}>;

export type WeeklyReview = Readonly<{
  signals: readonly WeeklyReviewSignal[];
  followUpQuestions: readonly string[];
  prompts: readonly string[];
}>;

function consistentReports<T extends { id: string }>(
  reports: readonly T[],
  value: (report: T) => string | null,
): T[] {
  const byId = new Map<string, T>();
  const conflicting = new Set<string>();
  for (const report of reports) {
    if (!report.id.trim()) continue;
    const previous = byId.get(report.id);
    if (previous && value(previous) !== value(report))
      conflicting.add(report.id);
    byId.set(report.id, report);
  }
  return [...byId.values()].filter(({ id }) => !conflicting.has(id));
}

/** Builds a conservative, deterministic summary while preserving week order. */
export function buildWeeklyReview(input: WeeklyReviewInput): WeeklyReview {
  const weeks = [...input.weeks].sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart),
  );
  const signals: WeeklyReviewSignal[] = [];
  const followUpQuestions: string[] = [];
  const recoveryQuestions: string[] = [];
  const targetQuestions: string[] = [];
  const prompts: string[] = [];

  for (const week of weeks) {
    const groupedOutcomes = new Map<
      string,
      NonNullable<typeof week.outcomes>[number][]
    >();
    for (const outcome of week.outcomes ?? []) {
      groupedOutcomes.set(outcome.plannedSessionId, [
        ...(groupedOutcomes.get(outcome.plannedSessionId) ?? []),
        outcome,
      ]);
    }
    for (const planned of week.plannedSessions) {
      const candidates = groupedOutcomes.get(planned.id) ?? [];
      const signatures = new Set(
        candidates.map((item) =>
          item.status === "completed"
            ? `completed:${item.activityId}`
            : `${item.status}:${item.reportId}`,
        ),
      );
      const outcome = signatures.size === 1 ? candidates[0] : undefined;
      const localDate = planned.asOfDate ?? week.asOfDate;
      const status =
        outcome?.status ??
        (planned.scheduledDate < localDate
          ? "past_unlogged"
          : planned.scheduledDate === localDate
            ? "current_unresolved"
            : "future_planned");
      signals.push({
        kind: "session_status",
        weekStart: week.weekStart,
        summary: `${planned.title ?? planned.sport} session: ${status}`,
        evidenceIds:
          outcome?.status === "completed"
            ? [planned.id, outcome.activityId]
            : outcome
              ? [planned.id, outcome.reportId]
              : [planned.id],
      });
      if (!outcome && status === "past_unlogged") {
        followUpQuestions.push(
          `Was the past ${planned.title ?? planned.sport} session completed, missed, or skipped?`,
        );
      }
    }

    for (const activity of week.unlinkedActivities ?? []) {
      signals.push({
        kind: "session_status",
        weekStart: week.weekStart,
        summary: `A recorded ${activity.sport} activity is not linked to a planned session.`,
        evidenceIds: [activity.id],
      });
      followUpQuestions.push(
        `Should a recorded ${activity.sport} activity be linked to a planned session?`,
      );
    }

    const fatigue = consistentReports(
      week.fatigueReports ?? [],
      (report) => report.status,
    );
    const uniqueHighFatigue = fatigue.filter(
      (report) => report.status === "unusually_tired",
    );
    if (uniqueHighFatigue.length >= 2) {
      signals.push({
        kind: "repeated_fatigue_report",
        weekStart: week.weekStart,
        summary: `Repeated athlete reports of unusual tiredness (${uniqueHighFatigue.length} distinct reports).`,
        evidenceIds: uniqueHighFatigue.map((report) => report.id),
        question: weeklyReviewQuestions.repeatedFatigue,
      });
      recoveryQuestions.push(weeklyReviewQuestions.repeatedFatigue);
      prompts.push(
        "Review recovery and the surrounding training context before considering a plan change.",
      );
    } else if (uniqueHighFatigue.length === 1) {
      signals.push({
        kind: "fatigue_report",
        weekStart: week.weekStart,
        summary: "One unusual tiredness report; repetition is not established.",
        evidenceIds: [uniqueHighFatigue[0].id],
      });
    } else if (fatigue.some((report) => report.status === "usual")) {
      const usualReports = fatigue.filter(
        (report) => report.status === "usual",
      );
      signals.push({
        kind: "fatigue_report",
        weekStart: week.weekStart,
        summary: "Explicit reports did not mark unusual tiredness.",
        evidenceIds: usualReports.map((report) => report.id),
      });
    }

    const paceOutcomes = consistentReports(
      week.paceTargetOutcomes ?? [],
      (report) => `${report.sport}:${report.outcome}`,
    );
    const missesBySport = new Map<string, string[]>();
    for (const pace of paceOutcomes) {
      if (pace.outcome !== "missed") continue;
      const ids = missesBySport.get(pace.sport) ?? [];
      ids.push(pace.id);
      missesBySport.set(pace.sport, ids);
    }
    for (const [sport, evidenceIds] of missesBySport) {
      if (evidenceIds.length < 2) continue;
      const question = weeklyReviewQuestions.repeatedPaceMisses(sport);
      signals.push({
        kind: "repeated_pace_target_misses",
        weekStart: week.weekStart,
        summary: `Repeated missed ${sport} pace targets (${evidenceIds.length} distinct reports).`,
        evidenceIds,
        sport,
        question,
      });
      targetQuestions.push(question);
      prompts.push(
        "Discuss the recorded pace outcomes and their context before drawing conclusions about progress.",
      );
    }
    for (const pace of paceOutcomes) {
      if (pace.outcome === null) continue;
      signals.push({
        kind: "pace_target_outcome",
        weekStart: week.weekStart,
        summary:
          pace.outcome === "no_target"
            ? `${pace.sport} pace outcome: no target was set.`
            : `${pace.sport} pace target outcome: ${pace.outcome}.`,
        evidenceIds: [pace.id],
      });
      if (
        pace.outcome === "missed" &&
        missesBySport.get(pace.sport)?.length === 1
      ) {
        followUpQuestions.push(
          `What context affected the ${pace.sport} pace target outcome?`,
        );
        prompts.push(
          "Discuss the recorded pace outcome and its context before drawing conclusions about progress.",
        );
      }
    }
  }

  if (weeks.every((week) => week.plannedSessions.length === 0)) {
    signals.push({
      kind: "missing_critical_data",
      weekStart: weeks.at(-1)?.weekStart ?? "",
      summary: "No planned-session records are available for this review.",
      evidenceIds: [],
    });
    followUpQuestions.push(
      "Which plan week and planned sessions should this review cover?",
    );
  }

  return {
    signals,
    followUpQuestions: [
      ...new Set([
        ...recoveryQuestions,
        ...targetQuestions,
        ...followUpQuestions,
      ]),
    ],
    prompts: [...new Set(prompts)],
  };
}
