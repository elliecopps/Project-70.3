import { buildWeeklyReview, WeeklyReviewWeek } from "./weeklyReview";

function week(overrides: Partial<WeeklyReviewWeek> = {}): WeeklyReviewWeek {
  return {
    weekStart: "2027-01-04",
    asOfDate: "2027-01-07",
    plannedSessions: [],
    ...overrides,
  };
}

describe("buildWeeklyReview", () => {
  it("keeps later-week records in the review instead of assuming the first week is current", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          weekStart: "2027-01-11",
          asOfDate: "2027-01-13",
          plannedSessions: [
            { id: "later", sport: "bike", scheduledDate: "2027-01-15" },
          ],
        }),
        week({
          weekStart: "2027-01-04",
          plannedSessions: [
            { id: "early", sport: "run", scheduledDate: "2027-01-05" },
          ],
        }),
      ],
    });

    expect(review.signals.map((signal) => signal.summary)).toEqual([
      "run session: past_unlogged",
      "bike session: future_planned",
    ]);
    expect(review.followUpQuestions).toHaveLength(1);
    expect(review.followUpQuestions[0]).toContain("run");
  });

  it("distinguishes explicit miss, skip, completion, past unlogged, current, and future sessions", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          plannedSessions: [
            { id: "done", sport: "run", scheduledDate: "2027-01-05" },
            { id: "miss", sport: "bike", scheduledDate: "2027-01-05" },
            { id: "skip", sport: "swim", scheduledDate: "2027-01-06" },
            { id: "past", sport: "strength", scheduledDate: "2027-01-06" },
            { id: "today", sport: "run", scheduledDate: "2027-01-07" },
            { id: "next", sport: "bike", scheduledDate: "2027-01-08" },
          ],
          outcomes: [
            {
              plannedSessionId: "done",
              status: "completed",
              activityId: "activity-1",
            },
            {
              plannedSessionId: "miss",
              status: "missed",
              reportId: "report-miss",
            },
            {
              plannedSessionId: "skip",
              status: "skipped",
              reportId: "report-skip",
            },
          ],
        }),
      ],
    });

    expect(review.signals.map((signal) => signal.summary)).toEqual([
      "run session: completed",
      "bike session: missed",
      "swim session: skipped",
      "strength session: past_unlogged",
      "run session: current_unresolved",
      "bike session: future_planned",
    ]);
    expect(review.signals[1].evidenceIds).toEqual(["miss", "report-miss"]);
    expect(review.followUpQuestions).toHaveLength(1);
    expect(review.followUpQuestions[0]).toContain("past");
  });

  it("uses caller-resolved local dates at timezone boundaries and records unlinked activity separately", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          asOfDate: "2027-01-08",
          plannedSessions: [
            {
              id: "local-today",
              sport: "run",
              scheduledDate: "2027-01-07",
              asOfDate: "2027-01-07",
            },
          ],
          unlinkedActivities: [{ id: "activity-unlinked", sport: "bike" }],
        }),
      ],
    });

    expect(review.signals[0].summary).toContain("current_unresolved");
    expect(review.signals[1].evidenceIds).toEqual(["activity-unlinked"]);
    expect(review.followUpQuestions).toEqual([
      "Should a recorded bike activity be linked to a planned session?",
    ]);
  });

  it("does not count a duplicate fatigue report ID as repetition", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          fatigueReports: [
            { id: "same", status: "unusually_tired" },
            { id: "same", status: "unusually_tired" },
            { id: "usual", status: "usual" },
          ],
        }),
      ],
    });

    expect(review.signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: "fatigue_report",
          summary:
            "One unusual tiredness report; repetition is not established.",
          evidenceIds: ["same"],
        }),
      ]),
    );
  });

  it("surfaces repeated fatigue and explicit pace outcomes with only their evidence IDs", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          fatigueReports: [
            { id: "fatigue-a", status: "unusually_tired" },
            { id: "fatigue-b", status: "unusually_tired" },
          ],
          paceTargetOutcomes: [
            { id: "pace-1", sport: "run", outcome: "missed" },
            { id: "pace-2", sport: "run", outcome: "missed" },
            { id: "pace-none", sport: "bike", outcome: "no_target" },
            { id: "pace-unknown", sport: "swim", outcome: null },
          ],
        }),
      ],
    });

    expect(review.signals.map((signal) => signal.evidenceIds)).toEqual([
      ["fatigue-a", "fatigue-b"],
      ["pace-1", "pace-2"],
      ["pace-1"],
      ["pace-2"],
      ["pace-none"],
      [],
    ]);
    expect(
      review.signals.some((signal) =>
        signal.summary.includes("no target was set"),
      ),
    ).toBe(true);
    expect(review.followUpQuestions).toHaveLength(3);
    expect(review.prompts).toHaveLength(2);
  });

  it("does not count conflicting reports about one activity as evidence", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          fatigueReports: [
            { id: "changed", status: "unusually_tired" },
            { id: "changed", status: "usual" },
            { id: "clear", status: "unusually_tired" },
          ],
          paceTargetOutcomes: [
            { id: "changed", sport: "run", outcome: "missed" },
            { id: "changed", sport: "run", outcome: "met" },
            { id: "clear", sport: "run", outcome: "missed" },
          ],
        }),
      ],
    });
    expect(review.signals.map(({ kind }) => kind)).toEqual([
      "fatigue_report",
      "pace_target_outcome",
      "missing_critical_data",
    ]);
  });

  it("does not combine missed targets across disciplines", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          plannedSessions: [],
          paceTargetOutcomes: [
            { id: "swim-a", sport: "swim", outcome: "missed" },
            { id: "run-a", sport: "run", outcome: "missed" },
          ],
        }),
      ],
    });

    expect(review.signals.map(({ kind }) => kind)).not.toContain(
      "repeated_pace_target_misses",
    );
    expect(review.followUpQuestions).toEqual([
      expect.stringContaining("swim pace"),
      expect.stringContaining("run pace"),
      expect.stringContaining("Which plan week"),
    ]);
  });

  it("puts recovery and repeated targets ahead of workout matching questions", () => {
    const review = buildWeeklyReview({
      weeks: [
        week({
          unlinkedActivities: [
            { id: "a", sport: "run" },
            { id: "b", sport: "bike" },
            { id: "c", sport: "swim" },
          ],
          fatigueReports: [
            { id: "run-a", status: "unusually_tired" },
            { id: "swim-a", status: "unusually_tired" },
          ],
          paceTargetOutcomes: [
            { id: "run-a", sport: "run", outcome: "missed" },
            { id: "swim-a", sport: "swim", outcome: "missed" },
            { id: "run-b", sport: "run", outcome: "missed" },
            { id: "swim-b", sport: "swim", outcome: "missed" },
          ],
        }),
      ],
    });

    expect(review.followUpQuestions.slice(0, 3)).toEqual([
      expect.stringContaining("recovery"),
      expect.stringContaining("run pace"),
      expect.stringContaining("swim pace"),
    ]);
    expect(
      review.signals
        .filter(({ kind }) => kind === "repeated_pace_target_misses")
        .map(({ evidenceIds }) => evidenceIds),
    ).toEqual([
      ["run-a", "run-b"],
      ["swim-a", "swim-b"],
    ]);
  });
});
