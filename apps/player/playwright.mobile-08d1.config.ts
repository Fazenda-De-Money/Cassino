import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: /mobile-polish-08d1\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  timeout: 120000,
  expect: { timeout: 10000 },
  use: {
    baseURL: "http://127.0.0.1:3304",
    headless: true,
  },
  projects: [
    {
      name: "mobile-software-swiftshader",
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
    {
      name: "mobile-real-gpu-amd",
      use: {
        launchOptions: {
          executablePath: "/usr/bin/google-chrome",
          args: [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--enable-webgl",
            "--ignore-gpu-blocklist",
            "--use-gl=angle",
            "--use-angle=gl-egl",
          ],
        },
      },
    },
  ],
  webServer: {
    command: "./node_modules/.bin/next start -H 127.0.0.1 -p 3304",
    url: "http://127.0.0.1:3304/mobile-shell-preview",
    reuseExistingServer: true,
    timeout: 60000,
  },
});
