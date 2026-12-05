import crypto from "node:crypto";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const e2eSecret = crypto.randomBytes(32).toString("hex");
const e2eBffSecret = crypto.randomBytes(24).toString("hex");
const backofficeDir = path.resolve(__dirname, "..", "backoffice");
const skipWebServer = process.env.PLAYWRIGHT_SKIP_WEBSERVER === "1";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3106",
    headless: true,
    launchOptions: {
      executablePath: "/usr/bin/google-chrome",
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    },
  },
  webServer: skipWebServer
    ? undefined
    : [
        {
          command: `rm -f /tmp/igc-player-e2e.db* && cd ${backofficeDir} && ./node_modules/.bin/next start -p 3105 -H 127.0.0.1`,
          url: "http://127.0.0.1:3105/login",
          reuseExistingServer: false,
          timeout: 60000,
          env: {
            PORT: "3105",
            IGC_DB_PATH: "/tmp/igc-player-e2e.db",
            IGC_ARGON2_MEMORY: "4096",
            IGC_ARGON2_PASSES: "1",
            IGC_JWT_SECRET: e2eSecret,
            IGC_ENFORCE_ADMIN_MFA: "true",
            PAM_INTERNAL_BFF_SECRET: e2eBffSecret,
            FINANCIAL_CORE_BASE_URL: "http://127.0.0.1:18080",
            FINANCIAL_CORE_TOKEN_SECRET: "",
          },
        },
        {
          command: "./node_modules/.bin/next start -p 3106 -H 127.0.0.1",
          url: "http://127.0.0.1:3106/api/health",
          reuseExistingServer: false,
          timeout: 60000,
          env: {
            PORT: "3106",
            PAM_BASE_URL: "http://127.0.0.1:3105",
            PAM_INTERNAL_BFF_SECRET: e2eBffSecret,
            FINANCIAL_CORE_BASE_URL: "http://127.0.0.1:18080",
            GAME_ENGINE_BASE_URL: "http://127.0.0.1:18081",
            PLAYER_REQUEST_TIMEOUT_MS: "1500",
            PLAYER_MAX_RETRIES: "0",
          },
        },
      ],
});
