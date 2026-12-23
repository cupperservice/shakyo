import { defineConfig, devices } from "@playwright/test";

const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  // テスト用の利用者（e2e@example.com）の手書き・グループを各テストの前に消して入れ直すので、並列にしない
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["html", { open: "never" }], ["line"]],
  use: {
    baseURL: clientUrl,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1180, height: 820 } },
    },
  ],
  globalSetup: "./global-setup.ts",
});
