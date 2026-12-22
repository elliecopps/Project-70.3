import { describe, expect, it } from "vitest";
import plist from "simple-plist";

describe("Expo plist override compatibility", () => {
  it("round trips the XML values used by native configuration", () => {
    const config = {
      CFBundleIdentifier: "com.example.demo",
      CFBundleDisplayName: "Demo",
    };
    expect(plist.parse(plist.stringify(config))).toEqual(config);
  });
});
