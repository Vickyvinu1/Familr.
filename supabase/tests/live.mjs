// Starts a throwaway database, builds the live app against it and runs the browser tests.
// To use your own, such as `npx supabase start`, set LIVE_URL, LIVE_KEY, DATABASE_URL and INBOX_URL.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
let stack;
let { LIVE_URL: url, LIVE_KEY: key, DATABASE_URL: database, INBOX_URL: inbox } = process.env;
if (!url) {
  stack = spawn(process.execPath, [fileURLToPath(new URL("stack.mjs", import.meta.url))], { stdio: ["ignore", "pipe", "inherit"] });
  const line = await new Promise((resolve, reject) => {
    createInterface({ input: stack.stdout }).once("line", resolve);
    stack.once("exit", () => reject(new Error("The database didn’t start.")));
  });
  ({ url, key, database, inbox } = JSON.parse(line));
}
const env = { ...process.env, NEXT_DIST_DIR: ".next-live", NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key, DATABASE_URL: database, INBOX_URL: inbox, NEXT_PUBLIC_SIGN_IN_CODE: "1" };
// The test runner needs this process’s stack to keep running, so nothing here may block it
const run = (command, args) => new Promise((resolve) => spawn(command, args, { cwd: root, env, stdio: "inherit" }).once("exit", resolve));
const code = (await run("npx", ["next", "build"])) || (await run("npx", ["playwright", "test", "-c", "playwright.live.config.ts", ...process.argv.slice(2)]));
stack?.kill("SIGTERM");
process.exit(code ?? 1);
