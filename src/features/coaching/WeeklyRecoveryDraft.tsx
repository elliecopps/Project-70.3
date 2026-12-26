import { useEffect, useState } from "react";
import { View } from "react-native";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { useAccount } from "../account/AccountProvider";
import { weeklyTrainingRecord } from "../planner/activities";
import { usePlanner } from "../planner/PlannerProvider";
import { mondayOf, shiftDate, todayInZone } from "../planner/schema";
import {
  draftRecoveryProposal,
  loadWeeklyReviewContext,
} from "./planProposals";
import { loadCoachingContext } from "./repository";
import { buildWeeklyReview, WeeklyReviewWeek } from "./weeklyReview";

type ReviewContext = Awaited<ReturnType<typeof loadWeeklyReviewContext>> & {
  baseline: string | null;
};

export function WeeklyRecoveryDraft({
  previousReason,
  rejectedSessionIds,
  hasPendingProposal,
  onDraft,
}: {
  previousReason?: string | null;
  rejectedSessionIds: readonly string[];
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
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [recoveryContext, setRecoveryContext] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      loadWeeklyReviewContext(),
      loadCoachingContext().catch(() => null),
    ])
      .then(([data, coaching]) => {
        if (active)
          setReview({
            ...data,
            baseline: coaching?.experience_and_baseline ?? null,
          });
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

  const { timeZone, candidates } = review;
  const now = new Date();
  const today = todayInZone(timeZone, now);
  const thisWeek = mondayOf(today);
  const lastWeek = shiftDate(thisWeek, -7);
  const recentWeeks = [1, 2, 3, 4].map((offset) =>
    shiftDate(thisWeek, -7 * offset),
  );
  const recorded = activities.filter(
    (activity) => new Date(activity.started_at) <= now,
  );
  const analysis = buildWeeklyReview({
    weeks: [lastWeek, thisWeek].map((weekStart) => {
      const {
        sessions: weekSessions,
        activities: weekActivities,
        unlinkedActivities,
      } = weeklyTrainingRecord(sessions, recorded, weekStart, timeZone);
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
  const available = candidates.filter(
    (candidate) =>
      candidate.scheduled_date > todayInZone(candidate.time_zone, now) &&
      !rejectedSessionIds.includes(candidate.id) &&
      !activities.some(
        ({ planned_session_id }) => planned_session_id === candidate.id,
      ),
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
      <Card title="Recent training evidence">
        <Body>
          Four completed local weeks in {timeZone}. Activities are grouped by
          their start date in this timezone. Recorded time and source are shown
          as entered; they do not establish tolerance or a training threshold.
        </Body>
        {review.baseline === null ? (
          <Body>Current training baseline could not be checked.</Body>
        ) : !review.baseline.trim() ? (
          <Body>
            Current training baseline has not been recorded in coaching context.
          </Body>
        ) : null}
        {recentWeeks.map((weekStart) => {
          const { activities: weekActivities } = weeklyTrainingRecord(
            sessions,
            recorded,
            weekStart,
            timeZone,
          );
          return (
            <View key={weekStart}>
              <Body>Week of {weekStart}</Body>
              {(["swim", "bike", "run", "strength"] as const).map((sport) => {
                const items = weekActivities.filter(
                  (item) => item.sport === sport,
                );
                if (items.length === 0) return null;
                const sourceLabel = {
                  manual: "manual reported",
                  tcx: "TCX lap",
                  fit: "FIT elapsed",
                } as const;
                const sources = (["manual", "tcx", "fit"] as const)
                  .map((source) => {
                    const sourceItems = items.filter(
                      (item) => item.source === source,
                    );
                    const count = sourceItems.length;
                    const seconds = Math.round(
                      sourceItems.reduce(
                        (total, item) => total + item.elapsed_seconds,
                        0,
                      ),
                    );
                    const hours = Math.floor(seconds / 3600);
                    const minutes = Math.round((seconds % 3600) / 60);
                    return count
                      ? `${sourceLabel[source]}: ${count}, ${hours}h ${minutes}m`
                      : "";
                  })
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <Body key={sport}>
                    {sport}: {items.length} recorded{" "}
                    {items.length === 1 ? "activity" : "activities"} · {sources}
                  </Body>
                );
              })}
              {weekActivities.some(
                (item) => item.planned_session_id === null,
              ) ? (
                <Body>
                  Unlinked recorded activities:{" "}
                  {
                    weekActivities.filter(
                      (item) => item.planned_session_id === null,
                    ).length
                  }
                  ; included once in sport totals.
                </Body>
              ) : null}
              {weekActivities.length === 0 && (
                <Body>
                  No completed activities recorded; planned sessions may be
                  unlogged.
                </Body>
              )}
            </View>
          );
        })}
        <Body>
          Unlinked or missing activity records do not establish what training
          was completed.
        </Body>
      </Card>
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
            {suggested.map(({ weekStart, kind, summary }) => (
              <Body key={`${weekStart}-${kind}`}>
                Week of {weekStart}: {summary}
              </Body>
            ))}
            <Body>
              One option is extra recovery. If you want to consider it, choose
              one lower priority workout you can skip.
            </Body>
            {previousReason && (
              <Body>Your last rejection reason: {previousReason}</Body>
            )}
            {hasPendingProposal ? (
              <Body>Review the open proposal before preparing another.</Body>
            ) : available.length === 0 ? (
              <Body>
                No new workout options are available on your active plans in the
                next seven days.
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
