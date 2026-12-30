import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    env: {
      DB_PATH: ":memory:",
      DISABLE_RATE_LIMIT: "true",
    },
  },
});
