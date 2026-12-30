import { useCallback, useRef, useState } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card, Screen } from "../../components/ui/Screen";
import { useAccount } from "../account/AccountProvider";
import { useProfileTrainingSettings } from "../account/ProfileContext";
import { TrainingTimeQuestion } from "../availability/TrainingTimeQuestion";
import { eventOptions, sportNames } from "../baseline/labels";
import { loadInitialPlanReview } from "../initial-plan/repository";
import type {
  InitialPlanReview,
  InitialPlanWorkout,
} from "../initial-plan/model";
import { phaseLabels } from "../coaching/trainingPosition";

export function PlanningReviewScreen({
  onBack,
  onOpenBaseline,
  onOpenCalendar,
  onOpenRaceGoal,
  onOpenAccess,
}: {
  onBack: () => void;
  onOpenBaseline: () => void;
  onOpenCalendar: () => void;
  onOpenRaceGoal: () => void;
  onOpenAccess: () => void;
}) {
  const profile = useProfileTrainingSettings();
  const ownerId = useAccount().session?.user.id;
  const timeZone =
    profile?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  return (
    <PlanningReviewContent
      key={`${ownerId ?? "signed-out"}:${timeZone}`}
      ownerId={ownerId}
      timeZone={timeZone}
      onBack={onBack}
      onOpenBaseline={onOpenBaseline}
      onOpenCalendar={onOpenCalendar}
      onOpenRaceGoal={onOpenRaceGoal}
      onOpenAccess={onOpenAccess}
    />
  );
}

function PlanningReviewContent({
  ownerId,
  timeZone,
  onBack,
  onOpenBaseline,
  onOpenCalendar,
  onOpenRaceGoal,
  onOpenAccess,
}: {
  ownerId?: string;
  timeZone: string;
  onBack: () => void;
  onOpenBaseline: () => void;
  onOpenCalendar: () => void;
  onOpenRaceGoal: () => void;
  onOpenAccess: () => void;
}) {
  const router = useRouter();
  const [review, setReview] = useState<InitialPlanReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(0);
  const load = useCallback(
    async (showLoading: boolean) => {
      const requestId = ++request.current;
      if (showLoading) {
        setLoading(true);
        setReview(null);
      }
      setError("");
      if (!ownerId) {
        setReview(null);
        setError(
          "Your account could not be confirmed. Return to Coach and try again.",
        );
        setLoading(false);
        return;
      }
      try {
        const result = await loadInitialPlanReview(ownerId, timeZone);
        if (requestId === request.current) setReview(result);
      } catch {
        if (requestId === request.current)
          setError(
            "Could not load your planning review. Check your connection and retry.",
          );
      } finally {
        if (requestId === request.current) setLoading(false);
      }
    },
    [ownerId, timeZone],
  );

  useFocusEffect(
    useCallback(() => {
      void load(true);
      return () => {
        request.current += 1;
      };
    }, [load]),
  );

  return (
    <Screen title="Planning review" demo={false}>
      <Action title="Back to Coach" variant="quiet" onPress={onBack} />
      <Body>
        Review your saved source and any missing planning information.
      </Body>
      {loading ? (
        <Card title="Loading review">
          <Body>Checking your saved plan and planning context…</Body>
        </Card>
      ) : null}
      {!loading && error ? (
        <Card title="Review unavailable">
          <Notice>{error}</Notice>
          <Action title="Retry review" onPress={() => void load(true)} />
        </Card>
      ) : null}
      {!loading && review?.kind === "missing_baseline" ? (
        <Card title="No saved planning baseline">
          <Body>
            Save a training baseline first to review an existing plan or guided
            setup.
          </Body>
          <Action title="Open training baseline" onPress={onOpenBaseline} />
        </Card>
      ) : null}
      {!loading && ownerId && review?.kind === "guided" ? (
        <GuidedReview
          review={review}
          ownerId={ownerId}
          onOpenBaseline={onOpenBaseline}
          onOpenRaceGoal={onOpenRaceGoal}
          onOpenAccess={onOpenAccess}
        />
      ) : null}
      {!loading && review?.kind === "existing_plan" ? (
        <ExistingPlanReview
          review={review}
          onOpenCoach={onBack}
          onOpenCalendar={onOpenCalendar}
          onOpenBaseline={onOpenBaseline}
          onOpenWorkout={(id) => router.push(`/workout?id=${id}`)}
        />
      ) : null}
      <Card title="What this review means">
        <Body>
          Planning information is not medical advice or clinical clearance. No
          workouts, targets, or calendar entries are created here.
        </Body>
      </Card>
    </Screen>
  );
}

function GuidedReview({
  review,
  ownerId,
  onOpenBaseline,
  onOpenRaceGoal,
  onOpenAccess,
}: {
  review: Extract<InitialPlanReview, { kind: "guided" }>;
  ownerId: string;
  onOpenBaseline: () => void;
  onOpenRaceGoal: () => void;
  onOpenAccess: () => void;
}) {
  return (
    <>
      <TrainingTimeQuestion ownerId={ownerId} />
      <Card title="Guided setup">
        <Body>
          Source · Athlete-reported baseline
          {sourceDate(review.baselineUpdatedAt)}
        </Body>
        <Body>
          {review.baseline.discipline === "running" ? "Running" : "Triathlon"} ·{" "}
          {eventOptions.find(
            ([value]) => value === review.baseline.event,
          )?.[1] ?? "Event not specified"}
        </Body>
        <Body>Experience · {review.baseline.experience ?? "Not provided"}</Body>
        <Body>
          Recent training · Athlete-reported. Missing measures are unknown.
        </Body>
        {(["swim", "bike", "run", "strength"] as const).map((sport) => (
          <Body key={sport}>
            {sportNames[sport]} ·{" "}
            {recentMeasures(review.baseline.recentTraining?.[sport])}
          </Body>
        ))}
        <Action
          title="Review training baseline"
          variant="secondary"
          onPress={onOpenBaseline}
        />
      </Card>
      {review.goal ? (
        <Card title="Race goal">
          <Body>
            {review.goal.name} · {review.goal.distance_label} ·{" "}
            {review.goal.race_date}
          </Body>
        </Card>
      ) : (
        <Card title="Race goal">
          <Body>No race goal is currently available.</Body>
          <Action
            title="Open Account · Race goal"
            variant="secondary"
            onPress={onOpenRaceGoal}
          />
        </Card>
      )}
      <Card title="Training access">
        <Body>
          {review.availabilitySummary ??
            "No current access summary is available."}
        </Body>
        {!review.availabilitySummary ? (
          <Action
            title="Open Coach · Training access"
            variant="secondary"
            onPress={onOpenAccess}
          />
        ) : null}
      </Card>
      <Card title="Workout authorship permissions">
        {(["swim", "bike", "run", "strength"] as const).map((sport) => (
          <Body key={sport}>
            {sportNames[sport]} ·{" "}
            {review.baseline.authoringSports.includes(sport)
              ? "Coach authorship enabled"
              : "Coach authorship off"}
          </Body>
        ))}
        <Body>
          This review contains no workout templates or training targets.
        </Body>
      </Card>
      <MissingInformation items={guidedOmissions(review)} />
    </>
  );
}

function ExistingPlanReview({
  review,
  onOpenCoach,
  onOpenCalendar,
  onOpenBaseline,
  onOpenWorkout,
}: {
  review: Extract<InitialPlanReview, { kind: "existing_plan" }>;
  onOpenCoach: () => void;
  onOpenCalendar: () => void;
  onOpenBaseline: () => void;
  onOpenWorkout: (id: string) => void;
}) {
  return (
    <>
      <Card title="Confirmed source plan">
        <Body>
          {review.plan?.name ?? "Linked plan unavailable"}
          {review.plan ? ` · version ${review.plan.version}` : ""}
        </Body>
        <Body>Baseline source date{sourceDate(review.baselineUpdatedAt)}</Body>
        {review.linkState !== "ready" ? (
          <Body>{linkStateMessage(review.linkState)}</Body>
        ) : review.positionState === "ready" &&
          review.phase &&
          review.currentWeek ? (
          <Body>
            {phaseLabels[review.phase]} · {weekLabel(review.currentWeek.number)}
          </Body>
        ) : (
          <Body>
            No phase and week position are confirmed. The displayed calendar
            weeks are unnumbered.
          </Body>
        )}
        {review.linkState !== "ready" ? (
          <Action
            title="Review training baseline"
            variant="secondary"
            onPress={onOpenBaseline}
          />
        ) : null}
        {review.linkState === "ready" && review.positionState === "missing" ? (
          <Action
            title="Open Coach · Current plan position"
            variant="secondary"
            onPress={onOpenCoach}
          />
        ) : null}
        <Body>
          The plan stays at its confirmed position. This review does not restart
          it at week one.
        </Body>
        <Action
          title="Open Calendar"
          variant="secondary"
          onPress={onOpenCalendar}
        />
      </Card>
      {review.linkState === "ready" && review.currentWeek && review.nextWeek ? (
        <>
          <WeekCard
            title={`Current week · ${weekLabel(review.currentWeek.number)} · ${dateLabel(review.currentWeek.startDate)} to ${dateLabel(review.currentWeek.endDate)}`}
            workouts={review.workouts.current}
            onOpenWorkout={onOpenWorkout}
          />
          <WeekCard
            title={`Next week · ${weekLabel(review.nextWeek.number)} · ${dateLabel(review.nextWeek.startDate)} to ${dateLabel(review.nextWeek.endDate)}`}
            workouts={review.workouts.next}
            onOpenWorkout={onOpenWorkout}
          />
        </>
      ) : (
        <Card title="Workout weeks">
          <Body>
            {review.linkState === "ready"
              ? "The calendar ranges for this plan are unavailable."
              : "Plan workouts are hidden because the saved plan link is unavailable or inactive."}
          </Body>
        </Card>
      )}
      <MissingInformation items={existingOmissions(review)} />
    </>
  );
}

function WeekCard({
  title,
  workouts,
  onOpenWorkout,
}: {
  title: string;
  workouts: InitialPlanWorkout[];
  onOpenWorkout: (id: string) => void;
}) {
  return (
    <Card title={title}>
      {workouts.length ? (
        workouts.map((workout) => (
          <Action
            key={workout.id}
            variant="quiet"
            title={`${dateLabel(workout.scheduled_date)} · ${sportNames[workout.sport]} · ${workout.title}${workout.status === "skipped" ? " · skipped" : ""}`}
            accessibilityLabel={`Open workout ${workout.title}, ${dateLabel(workout.scheduled_date)}`}
            onPress={() => onOpenWorkout(workout.id)}
          />
        ))
      ) : (
        <Body>No dated workouts are recorded for this week.</Body>
      )}
    </Card>
  );
}

function weekLabel(number: number | null) {
  return number === null ? "week not numbered" : `week ${number}`;
}

function sourceDate(value: string | null) {
  return value
    ? ` · saved ${value.slice(0, 10)}`
    : " · source date unavailable";
}

function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T12:00:00Z`));
}

function recentMeasures(value: Record<string, number> | undefined) {
  if (!value || Object.keys(value).length === 0) return "No measures reported";
  const labels: Record<string, string> = {
    sessions: "sessions/week",
    minutes: "minutes/week",
    distanceMeters: "distance (m/week)",
    longestMinutes: "longest (min)",
  };
  return Object.entries(value)
    .map(([key, amount]) => `${labels[key] ?? key}: ${amount}`)
    .join(" · ");
}

function linkStateMessage(
  state: "ready" | "missing" | "archived" | "not_active",
) {
  if (state === "missing")
    return "The selected plan link is missing. Reopen Training baseline to select and confirm the exact plan.";
  if (state === "archived")
    return "The selected plan is archived. Review its status in Calendar before relying on these dates.";
  if (state === "not_active")
    return "The selected plan is not active. Review its status in Calendar before relying on these dates.";
  return "A phase and current week have not been confirmed for this plan.";
}

function guidedOmissions(
  review: Extract<InitialPlanReview, { kind: "guided" }>,
) {
  const items = [...review.missingInformation];
  if (!Object.keys(review.baseline.recentTraining ?? {}).length)
    items.push("recent training measures by sport");
  return [...new Set(items)];
}

function existingOmissions(
  review: Extract<InitialPlanReview, { kind: "existing_plan" }>,
) {
  const items = [...review.missingInformation];
  if (review.linkState !== "ready")
    items.push("a usable link to the selected plan");
  if (review.positionState !== "ready" || !review.phase || !review.currentWeek)
    items.push("confirmed phase and current position");
  return [...new Set(items)];
}

function MissingInformation({ items }: { items: string[] }) {
  return (
    <Card title="Information to review">
      {items.length ? (
        items.map((item, index) => (
          <Body key={`${index}-${item}`}>• {item}</Body>
        ))
      ) : (
        <Body>
          No known omissions were reported. This is not a readiness or clearance
          decision.
        </Body>
      )}
    </Card>
  );
}
