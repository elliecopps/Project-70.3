import { useLayoutEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import { Action, Notice } from "../../components/ui/Form";
import { Body } from "../../components/ui/Screen";
import { backend } from "../../lib/supabase";

type TrainingExport = {
  schema_version: 1;
  exported_at: string;
  owner_user_id: string;
  scope: "first_party_training_records";
  data: Record<string, unknown>;
  excluded: string[];
};

function isTrainingExport(value: unknown): value is TrainingExport {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Partial<TrainingExport>;
  return (
    candidate.schema_version === 1 &&
    typeof candidate.exported_at === "string" &&
    typeof candidate.owner_user_id === "string" &&
    candidate.scope === "first_party_training_records" &&
    typeof candidate.data === "object" &&
    candidate.data !== null &&
    Array.isArray(candidate.excluded) &&
    candidate.excluded.every((item) => typeof item === "string")
  );
}

export function TrainingDataExport({
  expectedUserId,
}: {
  expectedUserId: string | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const alive = useRef(true);

  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function mayUpdate() {
    return alive.current;
  }

  async function download() {
    const requestedUserId = expectedUserId;
    if (!mayUpdate()) return;
    if (Platform.OS !== "web" || typeof document === "undefined") {
      setMessage(
        "Open Account settings in a web browser to download this file.",
      );
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const client = backend();
      const accountBefore = await client.auth.getUser();
      if (!mayUpdate()) return;
      if (
        accountBefore.error ||
        !accountBefore.data.user ||
        accountBefore.data.user.id !== requestedUserId
      ) {
        setMessage("Sign in again before requesting your export.");
        return;
      }
      const { data, error } = await client.rpc("export_owner_training_data");
      if (!mayUpdate()) return;
      if (error) {
        setMessage(
          error.code === "54000"
            ? "Your training export exceeds the current 5,000-record or 4 MiB data limit. Contact the project administrator for help."
            : "The export could not be created. Check your connection and sign in again if needed.",
        );
        return;
      }
      if (!isTrainingExport(data)) {
        setMessage("The export response could not be validated. Retry later.");
        return;
      }
      if (data.owner_user_id !== requestedUserId) {
        setMessage("Your account changed during export. Sign in and retry.");
        return;
      }
      const accountAfter = await client.auth.getUser();
      if (!mayUpdate()) return;
      if (
        accountAfter.error ||
        accountAfter.data.user?.id !== requestedUserId
      ) {
        setMessage("Your account changed during export. Sign in and retry.");
        return;
      }
      const blob = new Blob([JSON.stringify(data)], {
        type: "application/json",
      });
      let url: string | undefined;
      let link: HTMLAnchorElement | undefined;
      let revokeLater = false;
      try {
        const downloadUrl = URL.createObjectURL(blob);
        url = downloadUrl;
        link = document.createElement("a");
        link.href = downloadUrl;
        link.download = "project-70-3-training-export-v1.json";
        document.body.append(link);
        link.click();
        revokeLater = true;
        setTimeout(() => URL.revokeObjectURL(downloadUrl), 30_000);
        if (mayUpdate()) {
          setMessage("Download started. Check your browser downloads.");
        }
      } finally {
        link?.remove();
        if (url && !revokeLater) URL.revokeObjectURL(url);
      }
    } catch {
      if (mayUpdate())
        setMessage(
          "The export could not be created. Check your connection and retry.",
        );
    } finally {
      if (mayUpdate()) setBusy(false);
    }
  }

  return (
    <>
      <Body>
        Downloads your profile, race goals, training plans, planned workouts and
        schedule changes, and completed activity summaries as JSON. Coaching,
        nutrition, availability, provider accounts, raw files, credentials, and
        tokens are not included. Available in the web app; exports above 5,000
        total records or JSON data above 4 MiB are rejected without truncation.
      </Body>
      <Action
        title={busy ? "Preparing export…" : "Download training data (JSON)"}
        onPress={() => void download()}
        disabled={busy}
      />
      <Notice>{message}</Notice>
    </>
  );
}
