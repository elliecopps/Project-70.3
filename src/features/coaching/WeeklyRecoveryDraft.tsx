import { useEffect, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { useAccount } from "../account/AccountProvider";
import { weeklyTrainingRecord } from "../planner/activities";
import { usePlanner } from "../planner/PlannerProvider";
import { mondayOf, shiftDate, todayInZone } from "../planner/schema";
import {
  draftRecoveryProposal,
  loadRecoveryReviewContext,
} from "./planProposals";
import { loadCoachingContext } from "./repository";
import { RecentTrainingEvidence } from "./RecentTrainingEvidence";
import { buildWeeklyReview, WeeklyReviewWeek } from "./weeklyReview";

type ReviewContext = Awaited<ReturnType<typeof loadRecoveryReviewContext>>;

export function WeeklyRecoveryDraft({
  hasPendingProposal,
  onDraft,
}: {
  hasPendingProposal: boolean;
  onDraft: () => void;
}) {
  const { session } = useAccount();
  const {
    activities,
    sessions,
    loading: trainingLoading,
    error: trainingError,
  } = usePlanner();
  const [review, setReview] = useState<ReviewContext>();
  const [baseline, setBaseline] = useState<string | null>();
  const [baselineAttempt, setBaselineAttempt] = useState(0);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [recoveryContext, setRecoveryContext] = useState("");

  useEffect(() => {
    let active = true;
    void loadCoachingContext()
      .then((context) => {
        if (active) setBaseline(context.experience_and_baseline);
      })
      .catch(() => {
        if (active) setBaseline(null);
      });
    return () => {
      active = false;
    };
  }, [baselineAttempt]);

  useEffect(() => {
    let active = true;
    void loadRecoveryReviewContext()
      .then((data) => {
        if (active) setReview(data);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load your weekly review. Check your connection and retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (!session) return null;
  const userId = session.user.id;

  if (!review) {
    return error ? (
      <>
        <Notice>{error}</Notice>
        <Action
          title="Retry weekly review"
          onPress={() => {
            setError("");
            setAttempt((value) => value + 1);
          }}
        />
      </>
    ) : (
      <Body>Loading weekly training context…</Body>
    );
  }
  if (trainingLoading) return <Body>Loading workouts…</Body>;
  if (trainingError)
    return <Body>Refresh your training records before preparing a draft.</Body>;

  const { timeZone, candidates, declinedOptions } = review;
  const now = new Date();
  const today = todayInZone(timeZone, now);
  const thisWeek = mondayOf(today);
  const lastWeek = shiftDate(thisWeek, -7);
  const analysis = buildWeeklyReview({
    weeks: [lastWeek, thisWeek].map((weekStart) => {
      const {
        sessions: weekSessions,
        activities: weekActivities,
        unlinkedActivities,
      } = weeklyTrainingRecord(sessions, activities, weekStart, timeZone, now);
      return {
        weekStart,
        asOfDate: today,
        plannedSessions: weekSessions.map(({ session: item }) => ({
          id: item.id,
          title: item.title,
          sport: item.sport,
          scheduledDate: item.scheduled_date,
          asOfDate: todayInZone(item.time_zone, now),
        })),
        outcomes: weekSessions.flatMap<
          NonNullable<WeeklyReviewWeek["outcomes"]>[number]
        >(({ session: item, activity: actual }) => {
          if (actual)
            return [
              {
                plannedSessionId: item.id,
                status: "completed" as const,
                activityId: actual.id,
              },
            ];
          return item.status === "skipped"
            ? [
                {
                  plannedSessionId: item.id,
                  status: "skipped" as const,
                  reportId: item.id,
                },
              ]
            : [];
        }),
        unlinkedActivities,
        fatigueReports: weekActivities.map((item) => ({
          id: item.id,
          status: item.reported_fatigue ?? null,
        })),
        paceTargetOutcomes: weekActivities.map((item) => ({
          id: item.id,
          sport: item.sport,
          outcome: item.reported_pace_target ?? null,
        })),
      };
    }),
  });
  const suggested = analysis.signals.filter(
    ({ kind, evidenceIds }) =>
      (kind === "repeated_fatigue_report" ||
        kind === "repeated_pace_target_misses") &&
      evidenceIds.length >= 2,
  );
  const eligible = candidates.filter(
    (candidate) =>
      candidate.scheduled_date > todayInZone(candidate.time_zone, now) &&
      suggested.some(
        ({ sport }) => sport === undefined || sport === candidate.sport,
      ) &&
      !activities.some(
        ({ planned_session_id }) => planned_session_id === candidate.id,
      ),
  );
  const declined = eligible.flatMap((candidate) => {
    const previous = declinedOptions.find(
      ({ sessionId, weekStart }) =>
        sessionId === candidate.id &&
        weekStart === mondayOf(candidate.scheduled_date),
    );
    return previous ? [{ candidate, reason: previous.reason }] : [];
  });
  const available = eligible.filter(
    ({ id }) => !declined.some(({ candidate }) => candidate.id === id),
  );
  const selected = available.find(({ id }) => id === selectedId);

  async function draft() {
    if (!selected || hasPendingProposal || suggested.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await draftRecoveryProposal(
        userId,
        selected,
        suggested
          .filter(
            ({ sport }) => sport === undefined || sport === selected.sport,
          )
          .map(({ weekStart, summary }) => `Week of ${weekStart}: ${summary}`)
          .join(" "),
        recoveryContext,
      );
      setSelectedId("");
      setRecoveryContext("");
      onDraft();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not prepare a recovery draft.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <RecentTrainingEvidence
        activities={activities}
        sessions={sessions}
        thisWeek={thisWeek}
        timeZone={timeZone}
        baseline={baseline}
        refreshBaseline={() => {
          setBaseline(undefined);
          setBaselineAttempt((value) => value + 1);
        }}
        busy={busy}
      />
      <Card title="Training check-in">
        {analysis.followUpQuestions.slice(0, 3).map((question) => (
          <Body key={question}>{question}</Body>
        ))}
        {suggested.length === 0 ? (
          <Body>
            Log optional fatigue and pace feedback with workouts to help the
            coach spot patterns.
          </Body>
        ) : (
          <>
            {suggested.map(({ weekStart, kind, summary, evidenceIds }) => (
              <Body key={`${weekStart}-${kind}-${evidenceIds[0]}`}>
                Week of {weekStart}: {summary}
              </Body>
            ))}
            <Body>
              One option is extra recovery. If you want to consider it, choose
              one lower priority workout you can skip.
            </Body>
            {declined.map(({ candidate, reason }) => (
              <Body key={candidate.id}>
                Previously declined for {candidate.title} in the week of{" "}
                {mondayOf(candidate.scheduled_date)}.
                {reason ? ` Reason: ${reason}` : ""}
              </Body>
            ))}
            {hasPendingProposal ? (
              <Body>Review the open proposal before preparing another.</Body>
            ) : available.length === 0 ? (
              <Body>
                No eligible workout options match this feedback on your active
                plans in the next seven days.
              </Body>
            ) : (
              <>
                <Field
                  label="What changed in your recovery or schedule?"
                  value={recoveryContext}
                  onChangeText={setRecoveryContext}
                  maxLength={1000}
                  multiline
                  editable={!busy}
                />
                {available.map((candidate) => (
                  <Action
                    key={candidate.id}
                    title={`${candidate.title} · ${candidate.scheduled_date} · ${candidate.plan.name}`}
                    selected={selectedId === candidate.id}
                    onPress={() => setSelectedId(candidate.id)}
                    disabled={busy}
                  />
                ))}
                <Action
                  title="Draft recovery change"
                  onPress={() => void draft()}
                  disabled={busy || !selected || !recoveryContext.trim()}
                />
              </>
            )}
          </>
        )}
        <Notice>{error}</Notice>
      </Card>
    </>
  );
}
