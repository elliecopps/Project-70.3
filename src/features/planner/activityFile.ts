import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import type { DocumentPickerAsset } from "expo-document-picker";
import { maxFitActivityBytes, parseFitActivity } from "./fitActivity";
import { parseTcx, type TcxSummary } from "./tcx";

export type ActivityFileSummary = TcxSummary & { source: "fit" | "tcx" };

type ReadableActivityFile = Pick<
  globalThis.File,
  "size" | "text" | "arrayBuffer"
>;

async function readSummary(
  asset: DocumentPickerAsset,
  file: ReadableActivityFile,
): Promise<ActivityFileSummary> {
  if (
    (asset.size ?? 0) > maxFitActivityBytes ||
    file.size > maxFitActivityBytes
  ) {
    throw new Error("The activity file must be 10 MB or smaller.");
  }

  const name = asset.name.toLowerCase();
  if (name.endsWith(".fit")) {
    return {
      ...(await parseFitActivity(await file.arrayBuffer())),
      source: "fit",
    };
  }
  if (name.endsWith(".tcx")) {
    return { ...parseTcx(await file.text()), source: "tcx" };
  }
  throw new Error("Choose a .fit or .tcx activity file.");
}

export async function readActivityFile(
  asset: DocumentPickerAsset,
  platform: string = Platform.OS,
): Promise<ActivityFileSummary> {
  if (platform === "web") {
    try {
      if (!asset.file)
        throw new Error("The browser could not open the selected file.");
      return await readSummary(asset, asset.file);
    } finally {
      if (asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
    }
  }

  const cacheFile = new File(asset.uri);
  try {
    return await readSummary(asset, cacheFile);
  } finally {
    const cacheUri = Paths.cache.uri.endsWith("/")
      ? Paths.cache.uri
      : `${Paths.cache.uri}/`;
    if (cacheFile.uri.startsWith(cacheUri)) cacheFile.delete();
  }
}
