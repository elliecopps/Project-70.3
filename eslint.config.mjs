import { defineConfig } from "eslint/config";
import expoConfig from "eslint-config-expo/flat.js";
export default defineConfig([
  { ignores: ["dist/**"] },
  expoConfig,
  {
    files: ["supabase/functions/**/*.ts"],
    languageOptions: { globals: { Deno: "readonly" } },
  },
]);
