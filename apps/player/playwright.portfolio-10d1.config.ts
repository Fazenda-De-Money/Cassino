import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /portfolio-10d1\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 240000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3304",
    headless: true,
  },
  projects: [
    {
      name: "portfolio-chromium",
      use: {
        launchOptions: {
          executablePath: "/usr/bin/google-chrome",
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--enable-webgl",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
          ],
        },
      },
    },
  ],
  webServer: {
    command: "./node_modules/.bin/next start -H 127.0.0.1 -p 3304",
    url: "http://127.0.0.1:3304/mobile-shell-preview/portfolio",
    reuseExistingServer: true,
    timeout: 60000,
  },
});
