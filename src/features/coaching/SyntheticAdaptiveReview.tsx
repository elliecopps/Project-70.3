import { useMemo, useState } from "react";
import { Action, Field, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { emptyAvailability } from "../availability/model";
import { draftAdaptiveWeek, type AdaptiveWeekInput } from "./adaptiveWeek";

const planId = "00000000-0000-4000-8000-000000000101";
const zone = "America/Los_Angeles";
const bikeDurationSeconds = 3600;
const bikeWindows = [
  { date: "2027-03-08", time: "07:00:00", latestFinishTime: "08:00:00" },
  { date: "2027-03-08", time: "09:00:00", latestFinishTime: "09:30:00" },
  { date: "2027-03-09", time: "07:00:00", latestFinishTime: "08:00:00" },
  { date: "2027-03-14", time: "07:00:00", latestFinishTime: "08:30:00" },
];
const position: NonNullable<AdaptiveWeekInput["position"]> = {
  training_plan_id: planId,
  user_id: "00000000-0000-4000-8000-000000000102",
  phase: "build",
  anchor_date: "2027-03-01",
  anchor_week_number: 8,
  provenance: "athlete_confirmed",
  updated_at: "2027-03-01T12:00:00Z",
};
const base: AdaptiveWeekInput = {
  asOfDate: "2027-03-07",
  timeZone: zone,
  activePlanId: planId,
  activeVersion: 3,
  position,
  expectedPositionUpdatedAt: position.updated_at,
  priorWeekEvidence: {
    weekStart: "2027-03-01",
    asOfDate: "2027-03-07",
    plannedSessions: [
      { id: "prior-bike", sport: "bike", scheduledDate: "2027-03-04" },
    ],
    fatigueReports: [{ id: "fabricated-usual-fatigue", status: "usual" }],
  },
  safety: "clear",
  simulation: {
    sourcePlanId: planId,
    sourceVersion: 3,
    workouts: [
      {
        id: "fictional-run",
        sport: "run",
        scheduled_date: "2027-03-12",
        scheduled_time: "08:00:00",
        time_zone: zone,
        outcome: "planned",
        priority: 1,
        hard: true,
        fixed: false,
      },
      {
        id: "fictional-swim",
        sport: "swim",
        scheduled_date: "2027-03-13",
        scheduled_time: "07:00:00",
        time_zone: zone,
        outcome: "planned",
        priority: 1,
        hard: false,
        fixed: false,
      },
      {
        id: "fictional-bike",
        sport: "bike",
        scheduled_date: "2027-03-09",
        scheduled_time: "07:00:00",
        time_zone: zone,
        outcome: "planned",
        priority: 10,
        confirmedDurationSeconds: bikeDurationSeconds,
        hard: false,
        fixed: false,
      },
    ],
    eligible: {
      "fictional-run": [{ date: "2027-03-12", time: "08:00:00" }],
      "fictional-swim": [{ date: "2027-03-13", time: "07:00:00" }],
      "fictional-bike": bikeWindows,
    },
    availability: { ...emptyAvailability, pool_weekdays: [1, 6] },
    trips: [
      {
        id: "00000000-0000-4000-8000-000000000103",
        starts_on: "2027-03-09",
        ends_on: "2027-03-11",
        pool_access: false,
        bike_access: false,
      },
    ],
    recoveryHardDaySpacing: 1,
  },
};

type Decision = "approve" | "reject" | null;

export function SyntheticAdaptiveReview({
  safety = "clear",
}: {
  safety?: AdaptiveWeekInput["safety"];
}) {
  const [selectedBikeSlot, setSelectedBikeSlot] = useState<
    (typeof bikeWindows)[number] | null
  >(null);
  const [decision, setDecision] = useState<Decision>(null);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<"approved" | "rejected" | null>(null);
  const review = useMemo(() => {
    return draftAdaptiveWeek({
      ...base,
      safety,
      simulation: {
        ...base.simulation,
        eligible: selectedBikeSlot
          ? {
              ...base.simulation.eligible,
              "fictional-bike": [selectedBikeSlot],
            }
          : base.simulation.eligible,
      },
    });
  }, [safety, selectedBikeSlot]);

  return (
    <Card title="Synthetic proposal rehearsal · week eight to nine">
      <Body>
        Fabricated triathlete week · local rehearsal only. No real athlete data,
        database writes, network requests, or calendar changes.
      </Body>
      <Body>
        The simulator schedules existing sessions only. Workout content and
        training volume stay unchanged; run placement is protected.
      </Body>
      <Body>
        The fictional Tuesday–Thursday work trip has no bike access, so the bike
        session cannot stay on Tuesday.
      </Body>
      {review.status === "blocked" ? (
        <Card title="Review blocked">
          {review.issues.map((issue, index) => (
            <Body key={`${issue.reason}-${index}`}>
              {issue.reason}
              {issue.question ? ` ${issue.question}` : ""}
            </Body>
          ))}
          <Body>No approval or rejection actions are available.</Body>
          {safety === "clear" && selectedBikeSlot && !result && (
            <Action
              title="Restore original simulation"
              onPress={() => setSelectedBikeSlot(null)}
            />
          )}
        </Card>
      ) : (
        <>
          <Body>
            Week {review.targetWeekNumber} · {review.phase} · local dates in{" "}
            {zone}
          </Body>
          <Card title="Before and after">
            {review.simulation?.placements.map((placement) => {
              const workout = base.simulation.workouts.find(
                ({ id }) => id === placement.workoutId,
              );
              if (!workout) return null;
              const label =
                workout.sport[0]?.toUpperCase() + workout.sport.slice(1);
              const before = `${workout.scheduled_date} · ${workout.scheduled_time ?? "No set time"}`;
              const after = `${placement.date} · ${placement.time ?? "No set time"}`;
              return (
                <Card key={placement.workoutId} title={label}>
                  <Body>
                    Before: {before} · {zone}
                  </Body>
                  <Body>
                    After: {after} · {zone}
                  </Body>
                  <Body>
                    {placement.reason === "fixed"
                      ? "Protected run · fixed in its approved slot."
                      : placement.reason === "moved"
                        ? "Moved to an eligible slot."
                        : "Kept in its approved slot."}
                  </Body>
                </Card>
              );
            })}
          </Card>
          {!decision && !result && review.status === "ready" && (
            <>
              <Body>
                Try a different window for the {bikeDurationSeconds / 60}-minute
                bike workout. The simulator checks the entire week again.
              </Body>
              {bikeWindows
                .filter((slot) => slot.date !== "2027-03-09")
                .map((slot) => {
                  const key = `${slot.date}|${slot.time}`;
                  return (
                    <Action
                      key={key}
                      title={`Bike window: ${slot.date} · ${slot.time.slice(0, 5)}–${slot.latestFinishTime.slice(0, 5)}`}
                      selected={selectedBikeSlot === slot}
                      onPress={() => {
                        setSelectedBikeSlot(slot);
                        setDecision(null);
                      }}
                    />
                  );
                })}
              <Action
                title="Review approval"
                onPress={() => setDecision("approve")}
              />
              <Action
                title="Reject proposal"
                onPress={() => setDecision("reject")}
              />
            </>
          )}
          {decision === "approve" && (
            <>
              <Body>
                Confirm this complete simulated week as approved locally?
              </Body>
              <Action
                title="Confirm local approval"
                onPress={() => {
                  setResult("approved");
                  setDecision(null);
                }}
              />
              <Action
                title="Cancel decision"
                onPress={() => setDecision(null)}
              />
            </>
          )}
          {decision === "reject" && (
            <>
              <Field
                label="Why are you rejecting this proposal?"
                value={reason}
                onChangeText={setReason}
                maxLength={500}
                multiline
              />
              <Action
                title="Confirm local rejection"
                disabled={!reason.trim()}
                onPress={() => {
                  setResult("rejected");
                  setDecision(null);
                }}
              />
              <Action
                title="Cancel decision"
                onPress={() => setDecision(null)}
              />
            </>
          )}
          {result && (
            <>
              <Notice>
                {result === "approved"
                  ? "Locally approved for rehearsal only. Nothing was written."
                  : `Locally rejected: ${reason}`}
              </Notice>
              <Action
                title="Reset rehearsal"
                onPress={() => {
                  setResult(null);
                  setDecision(null);
                  setReason("");
                  setSelectedBikeSlot(null);
                }}
              />
            </>
          )}
        </>
      )}
    </Card>
  );
}
