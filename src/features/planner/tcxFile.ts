import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import type { DocumentPickerAsset } from "expo-document-picker";
import { parseTcx, TcxSummary } from "./tcx";

const maxFileSize = 10 * 1024 * 1024;

export async function readTcxAsset(
  asset: DocumentPickerAsset,
  platform: string = Platform.OS,
): Promise<TcxSummary> {
  if (platform === "web") {
    try {
      if (asset.size !== undefined && asset.size > maxFileSize) {
        throw new Error("TCX file must be 10 MB or smaller.");
      }
      if (!asset.name.toLowerCase().endsWith(".tcx")) {
        throw new Error("Choose a .tcx file.");
      }
      if (!asset.file)
        throw new Error("The browser could not open the selected file.");
      if (asset.file.size > maxFileSize) {
        throw new Error("TCX file must be 10 MB or smaller.");
      }
      return parseTcx(await asset.file.text());
    } finally {
      if (asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
    }
  }

  const cacheFile = new File(asset.uri);
  try {
    if (!asset.name.toLowerCase().endsWith(".tcx")) {
      throw new Error("Choose a .tcx file.");
    }
    if (asset.size !== undefined && asset.size > maxFileSize) {
      throw new Error("TCX file must be 10 MB or smaller.");
    }
    if (cacheFile.size > maxFileSize) {
      throw new Error("TCX file must be 10 MB or smaller.");
    }
    return parseTcx(await cacheFile.text());
  } finally {
    const cacheUri = Paths.cache.uri.endsWith("/")
      ? Paths.cache.uri
      : `${Paths.cache.uri}/`;
    if (cacheFile.uri.startsWith(cacheUri)) cacheFile.delete();
  }
}
