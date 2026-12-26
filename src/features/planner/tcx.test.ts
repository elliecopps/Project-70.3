import { parseTcx } from "./tcx";

const activity = (
  sport = "Running",
  laps = "<Lap><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>2500</DistanceMeters></Lap>",
) =>
  `<TrainingCenterDatabase><Activities><Activity Sport="${sport}"><Id>2027-01-05T09:00:00-06:00</Id>${laps}</Activity></Activities></TrainingCenterDatabase>`;

it("extracts only supported summary fields and preserves the ISO offset", () => {
  expect(parseTcx(activity())).toEqual({
    sport: "run",
    startedAt: "2027-01-05T09:00:00-06:00",
    elapsedSeconds: 600,
    distanceMeters: 2500,
  });
});

it("keeps distance unknown unless every structured lap has it", () => {
  expect(
    parseTcx(
      activity("Biking", "<Lap><TotalTimeSeconds>10</TotalTimeSeconds></Lap>"),
    ),
  ).toMatchObject({
    sport: "bike",
    elapsedSeconds: 10,
    distanceMeters: null,
  });
});

it("rounds summed fractional TCX lap times directly to stored seconds", () => {
  expect(
    parseTcx(
      activity(
        "Running",
        "<Lap><TotalTimeSeconds>10.25</TotalTimeSeconds></Lap><Lap><TotalTimeSeconds>10.25</TotalTimeSeconds></Lap>",
      ),
    ).elapsedSeconds,
  ).toBe(21);
});

it("accepts a realistic one-hour, one-hertz trackpoint activity under the file cap", () => {
  const trackpoints =
    "<Trackpoint><Time>2027-01-05T09:00:00Z</Time><Position><LatitudeDegrees>41.0</LatitudeDegrees><LongitudeDegrees>-87.0</LongitudeDegrees></Position></Trackpoint>".repeat(
      3600,
    );
  const xml = activity().replace(
    "</Activity>",
    `<Track>${trackpoints}</Track></Activity>`,
  );
  expect(parseTcx(xml)).toMatchObject({ sport: "run", elapsedSeconds: 600 });
});

it("ignores similarly named extension elements outside the direct TCX lap path", () => {
  const xml = activity(
    "Running",
    "<Lap><Extensions><Lap><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>1000</DistanceMeters></Lap></Extensions></Lap>",
  );
  expect(() => parseTcx(xml)).toThrow("elapsed time");
});

it("rejects multiple activities, unsupported sports, and missing lap time", () => {
  const twoActivities = activity().replace(
    "</Activities>",
    `${activity().split("<Activities>")[1].split("</Activities>")[0]}</Activities>`,
  );
  expect(() => parseTcx(twoActivities)).toThrow("exactly one activity");
  expect(() => parseTcx(activity("Other"))).toThrow("unsupported");
  expect(() =>
    parseTcx(
      activity("Running", "<Lap><DistanceMeters>100</DistanceMeters></Lap>"),
    ),
  ).toThrow("elapsed time");
  expect(() =>
    parseTcx(activity().replace("TrainingCenterDatabase", "WrongRoot")),
  ).toThrow("root is unsupported");
});

it("rejects document types and oversized inputs", () => {
  expect(() => parseTcx('<!DOCTYPE x [<!ENTITY e "x">]>' + activity())).toThrow(
    "document type",
  );
  expect(() => parseTcx("x".repeat(10 * 1024 * 1024 + 1))).toThrow("10 MB");
});
