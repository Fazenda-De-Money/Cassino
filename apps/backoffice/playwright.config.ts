import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3105",
    headless: true,
    launchOptions: {
      executablePath: "/usr/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
  webServer: {
    command:
      "rm -f /tmp/igc-e2e.db* && PORT=3105 IGC_DB_PATH=/tmp/igc-e2e.db IGC_ARGON2_MEMORY=4096 IGC_ARGON2_PASSES=1 IGC_JWT_SECRET=playwright-e2e-only-test-secret-key-32bytes-min npx next start -p 3105 -H 127.0.0.1",
    url: "http://127.0.0.1:3105/login",
    reuseExistingServer: false,
    timeout: 60000,
  },
});
