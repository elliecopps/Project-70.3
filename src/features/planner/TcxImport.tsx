import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { Action, Notice } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { usePlanner } from "./PlannerProvider";
import { activityInputSchema, recordImportedActivity } from "./activities";
import { TcxSummary } from "./tcx";
import { readTcxAsset } from "./tcxFile";

function displayZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function TcxImport() {
  const { setActivity } = usePlanner();
  const [summary, setSummary] = useState<TcxSummary | null>(null);
  const [timeZone, setTimeZone] = useState(displayZone());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function selectFile() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/vnd.garmin.tcx+xml",
          "application/xml",
          "text/xml",
          "application/octet-stream",
        ],
        copyToCacheDirectory: true,
        base64: false,
        multiple: false,
      });
      if (result.canceled) return;
      setSummary(null);
      setSummary(await readTcxAsset(result.assets[0]));
      setTimeZone(displayZone());
      setMessage(
        "Review the summary before saving. Trackpoint and GPS data are not retained.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not read this TCX file.",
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
        source: "tcx",
        reported_fatigue: null,
        reported_pace_target: null,
      });
      const { activity, outcome } = await recordImportedActivity(input);
      setActivity(activity);
      setSummary(null);
      const messages = {
        saved:
          "TCX activity saved. Review any planned-workout match separately in Progress.",
        existing: "This TCX activity is already in Progress.",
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
    <Card title="Import a TCX activity">
      <Body>
        Select one TCX file up to 10 MB. The app reads one activity summary and
        does not save the original file or GPS points.
      </Body>
      <Action
        title="Choose TCX file"
        onPress={() => void selectFile()}
        disabled={busy}
      />
      {summary && (
        <>
          <Body>Sport: {summary.sport}</Body>
          <Body>Started: {summary.startedAt}</Body>
          <Body>
            Recorded time from laps: {summary.elapsedSeconds} seconds (rounded
            to the nearest second)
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
