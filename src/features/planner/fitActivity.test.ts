import { FitBaseType, FitEncoder } from "fit-file-parser/encoder";
import { parseFitActivity } from "./fitActivity";

const start = new Date("2027-01-04T14:00:00Z");

function file(kind = 4, sessionCount = 1, distance = true): ArrayBuffer {
  const encoder = new FitEncoder();
  encoder.writeMessage(0, [
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: kind },
  ]);
  for (let i = 0; i < sessionCount; i++) {
    encoder.writeMessage(18, [
      {
        number: 2,
        size: 4,
        baseType: FitBaseType.Uint32,
        value: FitEncoder.toFitTimestamp(start),
      },
      { number: 5, size: 1, baseType: FitBaseType.Enum, value: 2 },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 1800400 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 1700000 },
      ...(distance
        ? [{ number: 9, size: 4, baseType: FitBaseType.Uint32, value: 1532500 }]
        : []),
    ]);
  }
  return encoder.close().slice().buffer as ArrayBuffer;
}

it("reads the actual single-session start, elapsed time and distance", async () => {
  await expect(parseFitActivity(file())).resolves.toEqual({
    sport: "bike",
    startedAt: start.toISOString(),
    elapsedSeconds: 1800,
    distanceMeters: 15325,
  });
  await expect(parseFitActivity(file(4, 1, false))).resolves.toMatchObject({
    distanceMeters: null,
  });
});

it("rejects planned workouts, multisession files and bad CRC", async () => {
  await expect(parseFitActivity(file(5))).rejects.toThrow(
    "recorded FIT activity",
  );
  await expect(parseFitActivity(file(4, 2))).rejects.toThrow(
    "exactly one activity session",
  );
  const bytes = file();
  new Uint8Array(bytes)[bytes.byteLength - 1] ^= 1;
  await expect(parseFitActivity(bytes)).rejects.toThrow("damaged");
});
