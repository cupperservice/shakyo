import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.test.ts"],
    env: {
      KAPPAAS_AUTH_URL: "http://kappaas-auth.test",
      KAPPAAS_ISSUER: "https://auth.test",
    },
  },
});
