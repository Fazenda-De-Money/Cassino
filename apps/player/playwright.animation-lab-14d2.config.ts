import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /animation-lab-14d2\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 240000,
  expect: { timeout: 12000 },
  use: {
    baseURL: "http://127.0.0.1:3304",
    headless: true,
  },
  projects: [
    {
      name: "animation-lab-14d2-chromium",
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
    url: "http://127.0.0.1:3304/mobile-shell-preview/animation-lab-14d2",
    reuseExistingServer: true,
    timeout: 60000,
  },
});
