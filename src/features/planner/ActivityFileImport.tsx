import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { usePlanner } from "./PlannerProvider";
import { activityInputSchema, recordImportedActivity } from "./activities";
import { readActivityFile, type ActivityFileSummary } from "./activityFile";

function displayZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function ActivityFileImport() {
  const { setActivity } = usePlanner();
  const [summary, setSummary] = useState<ActivityFileSummary | null>(null);
  const [timeZone, setTimeZone] = useState(displayZone());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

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
      setSummary(await readActivityFile(result.assets[0]));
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

  async function save() {
    if (!summary) return;
    setBusy(true);
    setMessage("");
    try {
      const input = activityInputSchema.parse({
        planned_session_id: null,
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
      setSummary(null);
      const messages = {
        saved:
          "Activity saved. Review any planned-workout match separately in Progress.",
        existing: "This activity is already in Progress.",
        conflict:
          "An activity with different details already exists for this sport and start. Review it in Progress.",
      };
      setMessage(messages[outcome]);
    } catch {
      setMessage(
        "Could not confirm this save. Your review is still open. Try saving again when connected.",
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
        disabled={busy}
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
          <Action
            title="Save reviewed activity"
            onPress={() => void save()}
            disabled={busy}
          />
          <Action
            title="Cancel import"
            onPress={() => setSummary(null)}
            disabled={busy}
          />
        </>
      )}
      <Notice>{message}</Notice>
    </Card>
  );
}
