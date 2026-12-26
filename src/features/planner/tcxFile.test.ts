import { readTcxAsset } from "./tcxFile";

it("reads the browser File from the picker without retaining its contents", async () => {
  const revoke = jest.spyOn(URL, "revokeObjectURL");
  const text =
    '<TrainingCenterDatabase><Activities><Activity Sport="Swimming"><Id>2027-01-05T09:00:00Z</Id><Lap><TotalTimeSeconds>100.2</TotalTimeSeconds></Lap></Activity></Activities></TrainingCenterDatabase>';
  const file = { size: text.length, text: jest.fn().mockResolvedValue(text) };
  await expect(
    readTcxAsset(
      {
        name: "session.tcx",
        uri: "blob:session",
        size: text.length,
        lastModified: 0,
        file: file as unknown as File,
      },
      "web",
    ),
  ).resolves.toEqual({
    sport: "swim",
    startedAt: "2027-01-05T09:00:00Z",
    elapsedSeconds: 100,
    distanceMeters: null,
  });
  expect(file.text).toHaveBeenCalledTimes(1);
  expect(revoke).toHaveBeenCalledWith("blob:session");
  revoke.mockRestore();
});
