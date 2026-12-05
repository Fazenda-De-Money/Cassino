import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /mobile-tablet-shell\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3304",
    headless: true,
    launchOptions: {
      executablePath: "/usr/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
  webServer: {
    command: "./node_modules/.bin/next start -H 127.0.0.1 -p 3304",
    url: "http://127.0.0.1:3304/mobile-shell-preview",
    reuseExistingServer: true,
    timeout: 60000,
  },
});
