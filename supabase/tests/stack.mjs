// Runs the parts of Supabase that familr uses, for tests on a machine without Docker:
// Postgres, the auth server, the data API, one address for both, and a mailbox. Everything is thrown away on exit.
// With Docker, `npx supabase start` does the same job.
import { execFileSync, spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { chownSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { AUTH_BIN, POSTGREST_BIN } = process.env;
if (!AUTH_BIN || !POSTGREST_BIN) throw new Error("Set AUTH_BIN and POSTGREST_BIN to the supabase/auth and PostgREST programs.");
const port = Number(process.env.STACK_PORT ?? 54321);
const [dbPort, authPort, restPort, mailPort, inboxPort] = [port + 1, port + 5, port + 6, port + 4, port + 3];
const here = path.dirname(fileURLToPath(import.meta.url));
const secret = "local-test-secret-with-at-least-32-characters";

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (role) => {
  const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ role, iss: "supabase", exp: 4102444800 })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
};

const versions = "/usr/lib/postgresql";
const bin = process.env.PG_BIN ?? path.join(versions, readdirSync(versions).sort((a, b) => a - b).at(-1), "bin");
const work = mkdtempSync(path.join(tmpdir(), "familr-stack-"));
const root = process.getuid() === 0; // Postgres refuses to run as root
if (root) chownSync(work, Number(execFileSync("id", ["-u", "postgres"])), Number(execFileSync("id", ["-g", "postgres"])));
const asOwner = (command, args) =>
  root ? execFileSync("runuser", ["-u", "postgres", "--", command, ...args], { cwd: work, stdio: "ignore" }) : execFileSync(command, args, { cwd: work, stdio: "ignore" });
const sql = (...args) =>
  execFileSync(`${bin}/psql`, ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", dbPort, "-U", "postgres", ...args], { stdio: ["ignore", "ignore", "inherit"] });

const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  try { asOwner(`${bin}/pg_ctl`, ["-D", `${work}/data`, "-m", "immediate", "stop"]); } catch { /* not running */ }
  rmSync(work, { recursive: true, force: true });
  process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
process.on("uncaughtException", (error) => { console.error(error); stop(1); });

function start(name, command, args, env) {
  const child = spawn(command, args, { env: { PATH: process.env.PATH, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  const keep = (chunk) => { log = (log + chunk).slice(-4000); if (process.env.STACK_LOG) process.stderr.write(chunk); };
  child.stdout.on("data", keep);
  child.stderr.on("data", keep);
  child.on("exit", (code) => { if (!stopping) { console.error(`${name} stopped (${code})\n${log}`); stop(1); } });
  children.push(child);
}

async function ready(url) {
  for (let tries = 0; tries < 100; tries++) {
    try { if ((await fetch(url)).ok) return; } catch { /* not yet */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${url} never answered`);
}

// Mailbox: accepts anything, and answers like Mailpit’s “latest message as text”.
const inbox = [];
net.createServer((socket) => {
  let buffer = "", body = null, to = "";
  socket.on("error", () => {});
  socket.write("220 mailbox\r\n");
  socket.on("data", (chunk) => {
    buffer += chunk;
    for (let end; (end = buffer.indexOf("\r\n")) >= 0; ) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      if (body !== null) {
        if (line !== ".") { body += `${line}\n`; continue; }
        inbox.unshift({ to, body: body.replace(/=\n/g, "").replace(/=3D/g, "=") });
        body = null;
        socket.write("250 ok\r\n");
      } else if (/^data/i.test(line)) { body = ""; socket.write("354 go\r\n"); }
      else if (/^quit/i.test(line)) { socket.end("221 bye\r\n"); }
      else { to = /^rcpt to:<(.+?)>/i.exec(line)?.[1].toLowerCase() ?? to; socket.write("250 ok\r\n"); }
    }
  });
}).listen(mailPort, "127.0.0.1");
http.createServer((request, response) => {
  const query = new URL(request.url, "http://x").searchParams.get("query") ?? "";
  const found = inbox.find((mail) => query === `to:${mail.to}`);
  response.writeHead(found ? 200 : 404).end(found?.body);
}).listen(inboxPort, "127.0.0.1");

asOwner(`${bin}/initdb`, ["-D", `${work}/data`, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-sync"]);
asOwner(`${bin}/pg_ctl`, ["-D", `${work}/data`, "-o", `-c listen_addresses=127.0.0.1 -c fsync=off -p ${dbPort} -k ${work}`, "-l", `${work}/log`, "-w", "start"]);
sql("-c", `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator;
  create role supabase_auth_admin login superuser; create schema auth authorization supabase_auth_admin;
  alter role supabase_auth_admin set search_path = auth;
  grant usage on schema auth, public to anon, authenticated, service_role;`);

const site = process.env.SITE_URL ?? "http://localhost:3108";
const template = (name) => `http://127.0.0.1:${port}/templates/${name}`;
const gateway = http.createServer((request, response) => {
  if (request.url.startsWith("/templates/")) {
    const file = path.join(here, "../templates", path.basename(request.url));
    return void response.writeHead(200, { "Content-Type": "text/html" }).end(readFileSync(file));
  }
  const to = request.url.startsWith("/auth/v1") ? authPort : request.url.startsWith("/rest/v1") ? restPort : null;
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": request.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "*" };
  if (request.method === "OPTIONS") return void response.writeHead(204, cors).end();
  if (!to) return void response.writeHead(404, cors).end();
  const upstream = http.request(
    { host: "127.0.0.1", port: to, path: request.url.slice(8) || "/", method: request.method, headers: request.headers },
    (reply) => { response.writeHead(reply.statusCode, { ...reply.headers, ...cors }); reply.pipe(response); },
  );
  upstream.on("error", () => response.writeHead(502, cors).end());
  request.pipe(upstream);
});
gateway.listen(port, "127.0.0.1");

const auth = {
  GOTRUE_DB_DRIVER: "postgres", GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin@127.0.0.1:${dbPort}/postgres?sslmode=disable`,
  DB_NAMESPACE: "auth", API_EXTERNAL_URL: `http://127.0.0.1:${port}/auth/v1`, GOTRUE_API_HOST: "127.0.0.1", GOTRUE_API_PORT: authPort,
  GOTRUE_SITE_URL: site, GOTRUE_URI_ALLOW_LIST: `${site}/**`,
  GOTRUE_JWT_SECRET: secret, GOTRUE_JWT_EXP: "3600", GOTRUE_JWT_AUD: "authenticated", GOTRUE_JWT_DEFAULT_GROUP_NAME: "authenticated", GOTRUE_JWT_ADMIN_ROLES: "service_role",
  GOTRUE_EXTERNAL_EMAIL_ENABLED: "true", GOTRUE_MAILER_AUTOCONFIRM: "false", GOTRUE_MAILER_OTP_LENGTH: "6", GOTRUE_SMTP_MAX_FREQUENCY: "1s", GOTRUE_RATE_LIMIT_EMAIL_SENT: "10000",
  GOTRUE_SMTP_HOST: "127.0.0.1", GOTRUE_SMTP_PORT: mailPort, GOTRUE_SMTP_ADMIN_EMAIL: "familr@example.test", GOTRUE_SMTP_SENDER_NAME: "familr",
  GOTRUE_MAILER_URLPATHS_CONFIRMATION: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_INVITE: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_RECOVERY: "/auth/v1/verify", GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE: "/auth/v1/verify",
  GOTRUE_MAILER_TEMPLATES_CONFIRMATION: template("sign-in.html"), GOTRUE_MAILER_TEMPLATES_MAGIC_LINK: template("sign-in.html"),
};
execFileSync(AUTH_BIN, ["migrate"], { env: { PATH: process.env.PATH, ...auth }, stdio: "pipe" });
start("auth", AUTH_BIN, ["serve"], auth);
await ready(`http://127.0.0.1:${authPort}/health`);

for (const file of readdirSync(path.join(here, "../migrations")).sort()) sql("-1", "-f", path.join(here, "../migrations", file));
sql("-f", path.join(here, "../seed.sql"));
start("data API", POSTGREST_BIN, [], {
  PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${dbPort}/postgres`, PGRST_DB_SCHEMAS: "public", PGRST_DB_ANON_ROLE: "anon",
  PGRST_JWT_SECRET: secret, PGRST_SERVER_HOST: "127.0.0.1", PGRST_SERVER_PORT: restPort,
});
await ready(`http://127.0.0.1:${port}/rest/v1/`);

console.log(JSON.stringify({ url: `http://127.0.0.1:${port}`, key: token("anon"), database: `postgres://postgres@127.0.0.1:${dbPort}/postgres`, inbox: `http://127.0.0.1:${inboxPort}` }));
