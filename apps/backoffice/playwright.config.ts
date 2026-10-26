import crypto from "node:crypto";
import { defineConfig } from "@playwright/test";

const e2eRuntimeSecret = process.env.IGC_JWT_SECRET || crypto.randomBytes(32).toString("hex");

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
    command: "rm -f /tmp/igc-e2e.db* && ./node_modules/.bin/next start -p 3105 -H 127.0.0.1",
    url: "http://127.0.0.1:3105/login",
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      PORT: "3105",
      IGC_DB_PATH: "/tmp/igc-e2e.db",
      IGC_ARGON2_MEMORY: "4096",
      IGC_ARGON2_PASSES: "1",
      IGC_JWT_SECRET: e2eRuntimeSecret,
      FINANCIAL_CORE_BASE_URL: process.env.FINANCIAL_CORE_BASE_URL || "http://127.0.0.1:8080",
      FINANCIAL_CORE_TOKEN_SECRET: process.env.FINANCIAL_CORE_TOKEN_SECRET || "",
      FINANCIAL_CORE_TOKEN_ISSUER: process.env.FINANCIAL_CORE_TOKEN_ISSUER || "core-zero-pam",
      FINANCIAL_CORE_TOKEN_AUDIENCE: process.env.FINANCIAL_CORE_TOKEN_AUDIENCE || "core-zero-financial-core",
      IGC_LAB_DEFAULT_PASSWORD: process.env.IGC_LAB_DEFAULT_PASSWORD || "",
    },
  },
});
