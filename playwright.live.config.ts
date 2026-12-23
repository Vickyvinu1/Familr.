import { defineConfig } from "@playwright/test";

const PORT = 3108;

/** The live app against a throwaway database. Start it with `npm run test:live`. */
export default defineConfig({
  testDir: "tests/live",
  fullyParallel: true,
  timeout: 45_000,
  workers: 2,
  reporter: "list",
  use: { actionTimeout: 7_000, baseURL: `http://localhost:${PORT}`, trace: "off", reducedMotion: "reduce" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: { command: `npm run start -- -p ${PORT}`, url: `http://localhost:${PORT}` },
});
