import { useState } from "react";
import { Card, Body } from "../../components/ui/Screen";
import { Action, Notice } from "../../components/ui/Form";
import {
  Activity,
  deleteActivity,
  linkActivityToSession,
  unlinkActivityFromSession,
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
        <Body>Imported {a.source.toUpperCase()} summary</Body>
      )}
      {a.notes && <Body>{a.notes}</Body>}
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
