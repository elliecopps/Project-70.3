import { useState } from "react";
import { Platform } from "react-native";
import { Action, Notice } from "../../components/ui/Form";
import { Body } from "../../components/ui/Screen";
import { SessionRow } from "./schema";
import { encodeWorkoutFit } from "./fitExport";

export function WorkoutExport({
  session,
  disabled = false,
}: {
  session: SessionRow;
  disabled?: boolean;
}) {
  const [message, setMessage] = useState("");
  if (session.status !== "planned" || !["run", "bike"].includes(session.sport))
    return null;
  if (Platform.OS !== "web") {
    return (
      <Body>Open this workout in the web app to download its FIT file.</Body>
    );
  }
  function download() {
    try {
      if (Platform.OS !== "web" || typeof document === "undefined") {
        throw new Error("FIT download is available in a web browser.");
      }
      const bytes = encodeWorkoutFit(session);
      const blob = new Blob([bytes.slice().buffer as ArrayBuffer], {
        type: "application/octet-stream",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${session.title.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "workout"}.fit`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMessage(
        "Download started. Check your browser downloads, then use the transfer instructions for your watch model.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not create the FIT workout.",
      );
    }
  }
  return (
    <>
      <Action
        title="Download FIT file"
        variant="secondary"
        compact
        onPress={download}
        disabled={disabled}
      />
      <Notice>
        {message ||
          "Downloads a workout file to your browser or device. Follow the transfer instructions for your watch model to move it onto the watch; this does not sync to a phone or verify device compatibility."}
      </Notice>
    </>
  );
}
