export function readBackendConfig(url?: string, key?: string) {
  if (!url && !key) return { mode: "demo" as const };
  if (!url || !key) return { mode: "invalid" as const };
  try {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" &&
      !(
        parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1", "10.0.2.2"].includes(parsed.hostname)
      )
    )
      return { mode: "invalid" as const };
    return { mode: "connected" as const, url, key };
  } catch {
    return { mode: "invalid" as const };
  }
}
