import { SaxesParser } from "saxes";
import { z } from "zod";

const summarySchema = z.object({
  sport: z.enum(["run", "bike", "swim"]),
  startedAt: z.iso.datetime({ offset: true }),
  elapsedSeconds: z.number().int().positive().max(604800),
  distanceMeters: z.number().positive().max(1000000).nullable(),
});
export type TcxSummary = z.infer<typeof summarySchema>;
const maxTcxBytes = 10 * 1024 * 1024;

/** Parse a deliberately small TCX summary subset. No trackpoint data is stored. */
export function parseTcx(xml: string): TcxSummary {
  if (xml.length > maxTcxBytes) {
    throw new Error("TCX file must be 10 MB or smaller.");
  }
  const stack: string[] = [];
  const activities: {
    sport: string | null;
    startedAt: string | null;
    startedAtCount: number;
    laps: {
      seconds: number | null;
      meters: number | null;
      secondsCount: number;
      metersCount: number;
    }[];
  }[] = [];
  let activity: (typeof activities)[number] | null = null;
  let lap: (typeof activities)[number]["laps"][number] | null = null;
  let leaf = "";
  let value = "";
  let activitiesContainerCount = 0;
  const parser = new SaxesParser({ xmlns: false });
  parser.on("doctype", () => {
    throw new Error(
      "TCX files with a document type declaration are not supported.",
    );
  });
  parser.on("error", (error) => {
    throw new Error(`Invalid TCX XML: ${error.message}`);
  });
  parser.on("opentag", ({ name, attributes }) => {
    if (stack.length >= 128) {
      throw new Error("TCX structure exceeds the supported nesting limit.");
    }
    if (stack.length === 0 && name !== "TrainingCenterDatabase") {
      throw new Error("TCX document root is unsupported.");
    }
    stack.push(name);
    if (
      name === "Activities" &&
      stack.length === 2 &&
      stack[0] === "TrainingCenterDatabase"
    ) {
      activitiesContainerCount += 1;
    } else if (
      name === "Activity" &&
      stack.length === 3 &&
      stack[1] === "Activities"
    ) {
      const sportAttribute = attributes.Sport;
      activity = {
        sport: typeof sportAttribute === "string" ? sportAttribute : null,
        startedAt: null,
        startedAtCount: 0,
        laps: [],
      };
      activities.push(activity);
    } else if (
      name === "Lap" &&
      activity &&
      stack.length === 4 &&
      stack[2] === "Activity"
    ) {
      lap = { seconds: null, meters: null, secondsCount: 0, metersCount: 0 };
      activity.laps.push(lap);
    }
    leaf = name;
    value = "";
  });
  parser.on("text", (text) => {
    if (leaf) value += text;
  });
  parser.on("cdata", (text) => {
    if (leaf) value += text;
  });
  parser.on("closetag", ({ name }) => {
    const text = value.trim();
    if (
      activity &&
      stack.length === 4 &&
      stack[2] === "Activity" &&
      name === "Id"
    ) {
      activity.startedAtCount += 1;
      if (activity.startedAtCount > 1) {
        throw new Error("TCX activity start is ambiguous.");
      }
      activity.startedAt = text;
    } else if (
      lap &&
      stack.length === 5 &&
      stack[3] === "Lap" &&
      name === "TotalTimeSeconds"
    ) {
      lap.secondsCount += 1;
      if (lap.secondsCount > 1) throw new Error("TCX lap time is ambiguous.");
      lap.seconds = finitePositive(text);
    } else if (
      lap &&
      stack.length === 5 &&
      stack[3] === "Lap" &&
      name === "DistanceMeters"
    ) {
      lap.metersCount += 1;
      if (lap.metersCount > 1)
        throw new Error("TCX lap distance is ambiguous.");
      lap.meters = finitePositive(text);
    }
    if (name === "Lap" && stack.length === 4 && stack[2] === "Activity") {
      lap = null;
    }
    if (
      name === "Activity" &&
      stack.length === 3 &&
      stack[1] === "Activities"
    ) {
      activity = null;
    }
    stack.pop();
    leaf = "";
    value = "";
  });
  try {
    parser.write(xml).close();
  } catch (error) {
    if (error instanceof Error) throw error;
    throw new Error("Invalid TCX XML.");
  }
  if (activitiesContainerCount !== 1 || activities.length !== 1) {
    throw new Error("Choose a TCX file containing exactly one activity.");
  }
  const item = activities[0];
  const sport =
    item.sport === "Running"
      ? "run"
      : item.sport === "Biking"
        ? "bike"
        : item.sport === "Swimming"
          ? "swim"
          : null;
  if (!sport) throw new Error("TCX activity sport is missing or unsupported.");
  if (
    !item.startedAt ||
    !z.iso.datetime({ offset: true }).safeParse(item.startedAt).success
  ) {
    throw new Error(
      "TCX activity start must include a valid UTC time or offset.",
    );
  }
  if (!item.laps.length || item.laps.some((entry) => entry.seconds === null)) {
    throw new Error(
      "TCX activity needs elapsed time for every structured lap.",
    );
  }
  const elapsedSeconds = Math.round(
    item.laps.reduce((sum, entry) => sum + (entry.seconds ?? 0), 0),
  );
  const distanceMeters = item.laps.every((entry) => entry.meters !== null)
    ? item.laps.reduce((sum, entry) => sum + (entry.meters ?? 0), 0)
    : null;
  return summarySchema.parse({
    sport,
    startedAt: item.startedAt,
    elapsedSeconds,
    distanceMeters,
  });
}

function finitePositive(value: string): number | null {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}
