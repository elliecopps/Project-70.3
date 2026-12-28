import { useState } from "react";
import { Text } from "react-native";
import { palette } from "../../components/ui/palette";
import * as DocumentPicker from "expo-document-picker";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { usePlanner } from "./PlannerProvider";
import { ActivityRecord } from "./ActivityRecord";
import {
  activityInputSchema,
  ImportedActivityLinkError,
  linkActivityToSession,
  matchingPlannedSessions,
  recordImportedActivity,
} from "./activities";
import type { Activity } from "./activities";
import { readActivityFile, type ActivityFileSummary } from "./activityFile";

function displayZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function ActivityFileImport() {
  const { setActivity, sessions, activities, reload } = usePlanner();
  const [summary, setSummary] = useState<ActivityFileSummary | null>(null);
  const [timeZone, setTimeZone] = useState(displayZone());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [receiptActivityId, setReceiptActivityId] = useState<string>();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const receiptActivity = activities.find(({ id }) => id === receiptActivityId);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null,
  );
  const [pendingMatch, setPendingMatch] = useState<{
    activity: Activity;
    sessionId: string;
  } | null>(null);
  const matches = summary
    ? matchingPlannedSessions(
        sessions,
        activities,
        summary.sport,
        summary.startedAt,
      )
    : [];
  const selectedMatch = matches.find(
    (session) => session.id === selectedSessionId,
  );

  async function selectFile() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
        base64: false,
        multiple: false,
      });
      if (result.canceled) return;
      setSummary(null);
      setReceiptActivityId(undefined);
      setReceiptOpen(false);
      setFeedbackSaved(false);
      setFeedbackOpen(false);
      setSummary(await readActivityFile(result.assets[0]));
      setSelectedSessionId(null);
      setPendingMatch(null);
      setTimeZone(displayZone());
      setMessage(
        "Review the summary before saving. Trackpoint and GPS data are not retained.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not read this activity file.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function save(plannedSessionId: string | null) {
    if (!summary) return;
    setBusy(true);
    setMessage("");
    try {
      const input = activityInputSchema.parse({
        planned_session_id: plannedSessionId,
        sport: summary.sport,
        started_at: summary.startedAt,
        time_zone: timeZone,
        elapsed_seconds: summary.elapsedSeconds,
        distance_meters: summary.distanceMeters,
        notes: null,
        source: summary.source,
        reported_fatigue: null,
        reported_pace_target: null,
      });
      const { activity, outcome } = await recordImportedActivity(input);
      setActivity(activity);
      setReceiptActivityId(activity.id);
      setReceiptOpen(false);
      setSummary(null);
      setSelectedSessionId(null);
      const destination = activity.planned_session_id
        ? sessions.find((session) => session.id === activity.planned_session_id)
        : null;
      const where = destination
        ? `linked to ${destination.title} in Calendar and saved in Progress`
        : activity.planned_session_id
          ? "linked to a planned workout in Calendar and saved in Progress"
          : "saved as an unplanned activity in Progress";
      setMessage(
        outcome === "saved"
          ? `Activity ${where}.`
          : outcome === "existing"
            ? `This activity was already ${where}.`
            : `A different activity already exists for this sport and start time. The existing record remains in Progress${destination ? ` and is linked to ${destination.title} in Calendar` : activity.planned_session_id ? " with a Calendar link" : " as an unplanned activity"}.`,
      );
    } catch (error) {
      if (error instanceof ImportedActivityLinkError) {
        setActivity(error.activity);
        setReceiptActivityId(error.activity.id);
        setReceiptOpen(false);
        setPendingMatch({
          activity: error.activity,
          sessionId: error.sessionId,
        });
        const session = sessions.find((item) => item.id === error.sessionId);
        setMessage(
          `Activity saved in Progress, but its Calendar match${session ? ` to ${session.title}` : ""} was not confirmed. Retry the same match below, or close this review and check the activity in Progress.`,
        );
        return;
      }
      setMessage(
        "Could not confirm this save. Your review is still open. Try saving again when connected.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function retryMatch() {
    if (!pendingMatch) return;
    setBusy(true);
    setMessage("");
    try {
      const activity = await linkActivityToSession(
        pendingMatch.activity.id,
        pendingMatch.sessionId,
      );
      setActivity(activity);
      const session = sessions.find(
        (item) => item.id === pendingMatch.sessionId,
      );
      setSummary(null);
      setSelectedSessionId(null);
      setPendingMatch(null);
      setReceiptActivityId(activity.id);
      setReceiptOpen(false);
      setMessage(
        `Activity linked to ${session?.title ?? "the planned workout"} in Calendar and saved in Progress.`,
      );
    } catch {
      setMessage(
        "The activity is saved in Progress, but the Calendar match is still unconfirmed. Retry the same match or close this review and check the activity in Progress.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Import an activity file">
      <Body>
        Select one FIT or TCX activity file up to 10 MB. The app reads one
        activity summary and does not save the original file or GPS points.
      </Body>
      <Action
        title="Choose FIT or TCX file"
        onPress={() => void selectFile()}
        disabled={busy || Boolean(pendingMatch)}
      />
      {summary && (
        <>
          <Body>Sport: {summary.sport}</Body>
          <Body>Started: {summary.startedAt}</Body>
          <Body>
            {summary.source === "fit"
              ? "Elapsed time including pauses"
              : "Recorded time from laps"}
            {": "}
            {summary.elapsedSeconds} seconds (rounded to the nearest second)
          </Body>
          <Body>
            Distance:{" "}
            {summary.distanceMeters === null
              ? "Unknown"
              : `${summary.distanceMeters} m`}
          </Body>
          <Body>Display timezone: {timeZone}</Body>
          {!pendingMatch && (
            <>
              <Body>Calendar match</Body>
              {matches.length ? (
                matches.map((session) => (
                  <Action
                    key={session.id}
                    title={`${session.title} · ${session.scheduled_date}`}
                    selected={selectedSessionId === session.id}
                    onPress={() => setSelectedSessionId(session.id)}
                    disabled={busy}
                  />
                ))
              ) : (
                <Body>
                  No planned workout matches this sport and local date.
                </Body>
              )}
              {selectedMatch && (
                <Body>Selected Calendar match: {selectedMatch.title}.</Body>
              )}
            </>
          )}
          {pendingMatch ? (
            <>
              <Action
                title="Retry Calendar match for saved activity"
                onPress={() => void retryMatch()}
                disabled={busy}
              />
              <Action
                title="Close review and check activity in Progress"
                onPress={() => {
                  setSummary(null);
                  setSelectedSessionId(null);
                  setPendingMatch(null);
                  setMessage(
                    "Activity is saved in Progress. Check its current Calendar match on the activity card.",
                  );
                  void reload();
                }}
                disabled={busy}
              />
            </>
          ) : (
            <>
              {selectedMatch && (
                <Action
                  title="Confirm match and save to Calendar and Progress"
                  onPress={() => void save(selectedMatch.id)}
                  disabled={busy}
                />
              )}
              <Action
                title="Save as unplanned activity to Progress"
                onPress={() => void save(null)}
                disabled={busy}
              />
            </>
          )}
          {!pendingMatch && (
            <Action
              title="Cancel import"
              onPress={() => setSummary(null)}
              disabled={busy}
            />
          )}
        </>
      )}
      <Notice>{message}</Notice>
      {feedbackSaved && <Notice>Workout feedback saved.</Notice>}
      {receiptActivity ? (
        <>
          <Text
            accessibilityRole="header"
            style={{ color: palette.ink, fontSize: 16, fontWeight: "700" }}
          >
            Import receipt · saved in Progress
          </Text>
          <Body>
            {receiptActivity.sport} ·{" "}
            {new Date(receiptActivity.started_at).toLocaleString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
              timeZone: receiptActivity.time_zone,
            })}{" "}
            · {Math.round(receiptActivity.elapsed_seconds / 60)} min
          </Body>
          <Action
            title={
              receiptOpen ? "Close activity details" : "View saved activity"
            }
            variant="secondary"
            onPress={() => setReceiptOpen((open) => !open)}
          />
          {receiptOpen ? (
            <ActivityRecord
              key={receiptActivity.id}
              activity={receiptActivity}
            />
          ) : null}
        </>
      ) : null}
      {!summary && receiptActivity && (
        <Action
          title="Add feedback for imported activity"
          onPress={() => setFeedbackOpen(true)}
          disabled={busy}
        />
      )}
      {feedbackOpen && receiptActivity && (
        <ActivityRecord
          key={receiptActivity.id}
          activity={receiptActivity}
          onFeedbackFinished={(saved) => {
            setFeedbackOpen(false);
            if (saved) setFeedbackSaved(true);
          }}
        />
      )}
    </Card>
  );
}
