import { readBackendConfig } from "./backendConfig";
it("distinguishes demo from broken configuration and requires HTTPS for hosted projects", () => {
  expect(readBackendConfig().mode).toBe("demo");
  expect(readBackendConfig("https://example.supabase.co").mode).toBe("invalid");
  expect(readBackendConfig("http://remote.example", "public-key").mode).toBe(
    "invalid",
  );
  expect(readBackendConfig("http://127.0.0.1:54321", "local-key").mode).toBe(
    "connected",
  );
});
