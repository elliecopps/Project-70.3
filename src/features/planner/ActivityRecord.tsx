import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Notice } from "../../components/ui/Form";
import {
  Activity,
  deleteActivity,
  linkActivityToSession,
  unlinkActivityFromSession,
  updateActivityFeedback,
} from "./activities";
import { SessionRow, todayInZone } from "./schema";
import { usePlanner } from "./PlannerProvider";

export function ActivityRecord({ activity: a }: { activity: Activity }) {
  const { removeActivity, sessions, activities, setActivity } = usePlanner();
  const [confirming, setConfirming] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [confirmLink, setConfirmLink] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fatigue, setFatigue] = useState(a.reported_fatigue ?? null);
  const [paceTarget, setPaceTarget] = useState(a.reported_pace_target ?? null);
  const [effort, setEffort] = useState(a.reported_effort ?? null);
  const [discomfort, setDiscomfort] = useState(a.reported_discomfort ?? null);
  const [feedbackBaseline, setFeedbackBaseline] = useState({
    reported_fatigue: a.reported_fatigue ?? null,
    reported_pace_target: a.reported_pace_target ?? null,
    reported_effort: a.reported_effort ?? null,
    reported_discomfort: a.reported_discomfort ?? null,
  });
  function openFeedback() {
    setFatigue(a.reported_fatigue ?? null);
    setPaceTarget(a.reported_pace_target ?? null);
    setEffort(a.reported_effort ?? null);
    setDiscomfort(a.reported_discomfort ?? null);
    setFeedbackBaseline({
      reported_fatigue: a.reported_fatigue ?? null,
      reported_pace_target: a.reported_pace_target ?? null,
      reported_effort: a.reported_effort ?? null,
      reported_discomfort: a.reported_discomfort ?? null,
    });
    setFeedbackOpen(true);
  }
  const localDateForSession = (session: SessionRow) =>
    todayInZone(session.time_zone, new Date(a.started_at));
  const candidates = reviewOpen
    ? sessions.filter(
        (session) =>
          session.status === "planned" &&
          session.sport === a.sport &&
          localDateForSession(session) === session.scheduled_date &&
          !a.planned_session_id,
      )
    : [];
  // A session is available only when no other actual activity claims it.
  const available = candidates.filter(
    (session) =>
      !activities.some(
        (activity) => activity.planned_session_id === session.id,
      ),
  );
  const selected = available.find((session) => session.id === selectedSession);
  const linkedSession = sessions.find(
    (session) => session.id === a.planned_session_id,
  );
  async function link() {
    if (!selectedSession) return;
    setBusy(true);
    setError("");
    try {
      const saved = await linkActivityToSession(a.id, selectedSession);
      setActivity(saved);
      setConfirmLink(false);
      setSelectedSession(null);
      setReviewOpen(false);
    } catch (cause) {
      const code =
        typeof cause === "object" && cause !== null && "code" in cause
          ? cause.code
          : undefined;
      setError(
        code === "23505" ||
          code === "40001" ||
          code === "55000" ||
          code === "P0002" ||
          code === "22023"
          ? "The workout or activity link changed. Refresh your training and review the available matches again."
          : "Could not confirm this link. Retry this same selection safely, or refresh your training to check whether it saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function unlink() {
    if (!a.planned_session_id) return;
    setBusy(true);
    setError("");
    try {
      const saved = await unlinkActivityFromSession(a.id, a.planned_session_id);
      setActivity(saved);
      setConfirmUnlink(false);
    } catch {
      setError(
        "Could not unlink this activity. Its actual metrics are unchanged; refresh and retry.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await deleteActivity(a.id);
      removeActivity(a.id);
    } catch {
      setError(
        "Could not delete the activity. Check your connection and refresh before retrying.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function saveFeedback() {
    setBusy(true);
    setError("");
    try {
      const saved = await updateActivityFeedback(
        a.id,
        {
          reported_fatigue: fatigue,
          reported_pace_target: paceTarget,
          reported_effort: effort,
          reported_discomfort: discomfort,
        },
        {
          ...feedbackBaseline,
        },
      );
      setActivity(saved);
      setFeedbackOpen(false);
    } catch {
      setError(
        "Could not save workout feedback. Your answers are retained; retry or refresh to check whether they saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title={`${a.sport} · ${a.started_at}`}>
      <Body>
        {Math.round(a.elapsed_seconds / 60)} min ·{" "}
        {a.distance_meters === null
          ? "Distance unknown"
          : `${a.distance_meters} m`}{" "}
        · {a.time_zone}
      </Body>
      {a.source !== "manual" && (
        <Body>
          Imported {a.source.toUpperCase()} summary · elapsed time includes
          pauses for FIT; TCX time sums recorded lap times.
        </Body>
      )}
      {!a.planned_session_id && (
        <Body>
          Match rationale: suggestions use sport and the activity start date in
          the planned workout timezone. Start date here:{" "}
          {todayInZone(a.time_zone, new Date(a.started_at))} ({a.time_zone}).
        </Body>
      )}
      {a.notes && <Body>{a.notes}</Body>}
      <Body>
        Workout feedback: {a.reported_fatigue ?? "not recorded"} ·{" "}
        {a.reported_pace_target ?? "pace not recorded"} ·{" "}
        {a.reported_effort ?? "effort not recorded"} ·{" "}
        {a.reported_discomfort ?? "discomfort not recorded"}
      </Body>
      <Action
        title={
          feedbackOpen
            ? "Edit workout feedback"
            : "Add or edit workout feedback"
        }
        onPress={openFeedback}
        disabled={busy || feedbackOpen}
      />
      {feedbackOpen && (
        <>
          <Body>Optional workout feedback</Body>
          <Body>How tired did you feel?</Body>
          <Action
            title="Usual fatigue"
            selected={fatigue === "usual"}
            onPress={() => setFatigue(fatigue === "usual" ? null : "usual")}
            disabled={busy}
          />
          <Action
            title="Unusually tired"
            selected={fatigue === "unusually_tired"}
            onPress={() =>
              setFatigue(
                fatigue === "unusually_tired" ? null : "unusually_tired",
              )
            }
            disabled={busy}
          />
          <Body>How did you do against your pace target?</Body>
          <Action
            title="Met pace target"
            selected={paceTarget === "met"}
            onPress={() => setPaceTarget(paceTarget === "met" ? null : "met")}
            disabled={busy}
          />
          <Action
            title="Missed pace target"
            selected={paceTarget === "missed"}
            onPress={() =>
              setPaceTarget(paceTarget === "missed" ? null : "missed")
            }
            disabled={busy}
          />
          <Action
            title="No pace target"
            selected={paceTarget === "no_target"}
            onPress={() =>
              setPaceTarget(paceTarget === "no_target" ? null : "no_target")
            }
            disabled={busy}
          />
          <Body>How did the effort compare with what you expected?</Body>
          <Action
            title="Easier than expected"
            selected={effort === "easier"}
            onPress={() => setEffort(effort === "easier" ? null : "easier")}
            disabled={busy}
          />
          <Action
            title="As expected"
            selected={effort === "as_expected"}
            onPress={() =>
              setEffort(effort === "as_expected" ? null : "as_expected")
            }
            disabled={busy}
          />
          <Action
            title="Harder than expected"
            selected={effort === "harder"}
            onPress={() => setEffort(effort === "harder" ? null : "harder")}
            disabled={busy}
          />
          <Body>Did you have discomfort?</Body>
          <Action
            title="No discomfort"
            selected={discomfort === "none"}
            onPress={() => setDiscomfort(discomfort === "none" ? null : "none")}
            disabled={busy}
          />
          <Action
            title="Mild discomfort"
            selected={discomfort === "mild"}
            onPress={() => setDiscomfort(discomfort === "mild" ? null : "mild")}
            disabled={busy}
          />
          <Action
            title="Moderate discomfort"
            selected={discomfort === "moderate"}
            onPress={() =>
              setDiscomfort(discomfort === "moderate" ? null : "moderate")
            }
            disabled={busy}
          />
          <Action
            title="Severe discomfort"
            selected={discomfort === "severe"}
            onPress={() =>
              setDiscomfort(discomfort === "severe" ? null : "severe")
            }
            disabled={busy}
          />
          <Action
            title="Save workout feedback"
            onPress={() => void saveFeedback()}
            disabled={busy}
          />
          <Action
            title="Cancel feedback"
            onPress={() => {
              setFatigue(a.reported_fatigue ?? null);
              setPaceTarget(a.reported_pace_target ?? null);
              setEffort(a.reported_effort ?? null);
              setDiscomfort(a.reported_discomfort ?? null);
              setFeedbackBaseline({
                reported_fatigue: a.reported_fatigue ?? null,
                reported_pace_target: a.reported_pace_target ?? null,
                reported_effort: a.reported_effort ?? null,
                reported_discomfort: a.reported_discomfort ?? null,
              });
              setFeedbackOpen(false);
              setError("");
            }}
            disabled={busy}
          />
        </>
      )}
      {a.planned_session_id ? (
        <>
          <Body>
            {linkedSession
              ? `Linked to ${linkedSession.title} · ${linkedSession.scheduled_date}${linkedSession.scheduled_time ? ` ${linkedSession.scheduled_time.slice(0, 5)}` : ""} · ${linkedSession.time_zone}.`
              : "Linked to a planned workout."}
          </Body>
          <Action
            title={
              confirmUnlink
                ? "Confirm unlink and keep actual activity"
                : "Fix mistaken workout link"
            }
            onPress={() => {
              if (confirmUnlink) void unlink();
              else {
                setConfirmUnlink(true);
                setConfirming(false);
                setReviewOpen(false);
              }
            }}
            disabled={busy}
          />
          {confirmUnlink && (
            <>
              <Body>
                Unlink this record from the planned workout? The actual activity
                and its metrics will be kept.
              </Body>
              <Action
                title="Keep current link"
                onPress={() => setConfirmUnlink(false)}
                disabled={busy}
              />
            </>
          )}
        </>
      ) : (
        <>
          <Action
            title={reviewOpen ? "Close workout review" : "Review workout match"}
            onPress={() => {
              setConfirming(false);
              setReviewOpen((open) => !open);
              setSelectedSession(null);
              setConfirmLink(false);
              setError("");
            }}
            disabled={busy}
          />
          {reviewOpen &&
            available.map((session) => (
              <Action
                key={session.id}
                title={`${session.title} · ${session.scheduled_date}${session.scheduled_time ? ` ${session.scheduled_time.slice(0, 5)}` : ""} · ${session.time_zone}`}
                selected={selectedSession === session.id}
                onPress={() => {
                  setSelectedSession(session.id);
                  setConfirmLink(false);
                  setError("");
                }}
                disabled={busy}
              />
            ))}
          {reviewOpen && available.length === 0 && (
            <Body>
              No unlinked planned workouts match this sport and local date.
            </Body>
          )}
          {selected && (
            <Action
              title={
                confirmLink
                  ? `Confirm: ${selected.title} · ${selected.scheduled_date}${selected.scheduled_time ? ` ${selected.scheduled_time.slice(0, 5)}` : ""} · ${selected.time_zone}`
                  : `Review: ${selected.title} · ${selected.scheduled_date}`
              }
              onPress={() => (confirmLink ? void link() : setConfirmLink(true))}
              disabled={busy}
            />
          )}
          {selected && (
            <Action
              title="Cancel selection"
              onPress={() => {
                setSelectedSession(null);
                setConfirmLink(false);
              }}
              disabled={busy}
            />
          )}
          {confirmLink && selected && (
            <Body>
              Confirm linking to {selected.title} on {selected.scheduled_date} (
              {selected.time_zone})? Actual activity metrics will be kept.
            </Body>
          )}
        </>
      )}
      <Action
        title={
          confirming
            ? "Confirm permanent activity deletion"
            : "Delete incorrect activity"
        }
        onPress={() => {
          if (confirming) void remove();
          else {
            setConfirming(true);
            setConfirmUnlink(false);
            setReviewOpen(false);
          }
        }}
        disabled={busy}
      />
      {confirming && (
        <>
          <Body>
            Delete this actual record permanently? Its planned workout will be
            retained.
          </Body>
          <Action
            title="Keep activity"
            onPress={() => setConfirming(false)}
            disabled={busy}
          />
        </>
      )}
      <Notice>{error}</Notice>
    </Card>
  );
}
