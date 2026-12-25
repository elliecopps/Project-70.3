import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import { sessionRowSchema, type SessionRow } from "./schema";

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31);
const MAX_STEPS = 50;

function invalid(reason: string): never {
  throw new Error(`This workout cannot be exported to FIT: ${reason}`);
}

function fitString(value: string, field: string): Uint8Array {
  const bytes = FitEncoder.string(value);
  if (bytes.length > 255)
    invalid(`${field} is longer than the FIT format supports.`);
  return bytes;
}

/** Encodes only explicitly timed or distanced run/bike steps, without targets. */
export function encodeWorkoutFit(
  value: SessionRow,
  now = new Date(),
): Uint8Array {
  const parsed = sessionRowSchema.safeParse(value);
  if (!parsed.success) invalid("the workout format is invalid.");
  const session = parsed.data;
  if (session.status !== "planned")
    invalid("skipped workouts are not exportable.");
  if (session.sport !== "run" && session.sport !== "bike") {
    invalid("only run and bike workouts are supported.");
  }
  const stepCount = session.workout_steps.reduce(
    (total, step) => total + (step.repeats ?? 1),
    0,
  );
  if (stepCount > MAX_STEPS) {
    invalid(`workouts are limited to ${MAX_STEPS} encoded steps.`);
  }
  if (session.workout_steps.length === 0)
    invalid("there are no workout steps.");

  const encodedSteps = session.workout_steps.flatMap((step, index) => {
    if (step.restSeconds) {
      invalid(
        `step ${index + 1} includes recovery time whose placement needs to be specified.`,
      );
    }
    const hasDistance = step.distanceMeters !== undefined;
    const hasDuration = step.durationMinutes !== undefined;
    if (hasDistance === hasDuration) {
      invalid(
        `step ${index + 1} must have exactly one explicit duration or distance.`,
      );
    }
    const amount = hasDistance
      ? (step.distanceMeters ?? 0) * 100
      : (step.durationMinutes ?? 0) * 60_000;
    const encodedAmount = Math.round(amount);
    if (
      Math.abs(amount - encodedAmount) > 1e-6 ||
      !Number.isSafeInteger(encodedAmount) ||
      encodedAmount <= 0 ||
      encodedAmount >= 0xffffffff
    ) {
      invalid(
        `step ${index + 1} has a value outside the FIT format's safe range.`,
      );
    }
    const label = fitString(step.label, `step ${index + 1} name`);
    const instruction = fitString(
      step.instruction,
      `step ${index + 1} instruction`,
    );
    return Array.from({ length: step.repeats ?? 1 }, () => ({
      durationType: hasDistance ? 1 : 0,
      amount: encodedAmount,
      label,
      instruction,
    }));
  });

  const created = Math.floor((now.getTime() - FIT_EPOCH_MS) / 1000);
  if (!Number.isSafeInteger(created) || created < 0 || created >= 0xffffffff)
    invalid("the file creation date is outside the FIT range.");
  const encoder = new FitEncoder();
  encoder.writeMessage(0, [
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: 5 }, // workout file
    { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 255 }, // development manufacturer
    { number: 2, size: 2, baseType: FitBaseType.Uint16, value: 0 },
    {
      number: 3,
      size: 4,
      baseType: FitBaseType.Uint32z,
      value: 1 + Math.floor(Math.random() * 0xffffffff),
    },
    { number: 4, size: 4, baseType: FitBaseType.Uint32, value: created },
  ]);
  const title = fitString(session.title, "workout title");
  encoder.writeMessage(26, [
    {
      number: 4,
      size: 1,
      baseType: FitBaseType.Enum,
      value: session.sport === "run" ? 1 : 2,
    },
    {
      number: 6,
      size: 2,
      baseType: FitBaseType.Uint16,
      value: encodedSteps.length,
    },
    {
      number: 8,
      size: title.length,
      baseType: FitBaseType.String,
      value: title,
    },
  ]);
  for (const [index, step] of encodedSteps.entries()) {
    encoder.writeMessage(27, [
      {
        number: 0,
        size: step.label.length,
        baseType: FitBaseType.String,
        value: step.label,
      },
      {
        number: 1,
        size: 1,
        baseType: FitBaseType.Enum,
        value: step.durationType,
      },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: step.amount },
      { number: 3, size: 1, baseType: FitBaseType.Enum, value: 2 }, // open target
      { number: 7, size: 1, baseType: FitBaseType.Enum, value: 0 }, // active
      {
        number: 8,
        size: step.instruction.length,
        baseType: FitBaseType.String,
        value: step.instruction,
      },
      { number: 254, size: 2, baseType: FitBaseType.Uint16, value: index },
    ]);
  }
  return encoder.close();
}
