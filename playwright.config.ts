import { defineConfig } from "@playwright/test";

const PORT = 3107;

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  timeout: 20_000,
  workers: 3,
  reporter: "list",
  use: { actionTimeout: 5_000, baseURL: `http://localhost:${PORT}`, trace: "off", reducedMotion: "reduce" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: "tablet", use: { viewport: { width: 768, height: 1024 } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    // Shows the AI button. Opens the map too. Tests answer both themselves, so nothing is sent.
    env: { ANTHROPIC_API_KEY: "test-only", GOOGLE_MAPS_KEY: "test-only", GOOGLE_MAPS_OPEN: "on" },
  },
});
