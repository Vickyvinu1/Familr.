import { execFileSync } from "node:child_process";
import { expect, type Browser, type Page } from "@playwright/test";

const { INBOX_URL, DATABASE_URL } = process.env;
let used = 0;
/** A new address each time, so tests don’t meet each other’s accounts. */
export const address = (name: string) => `${name.toLowerCase()}-${process.pid}-${Date.now()}-${used++}@example.test`;

export async function readEmail(to: string): Promise<{ code: string; link: string }> {
  let mail = "";
  await expect(async () => {
    const response = await fetch(`${INBOX_URL}/view/latest.txt?query=${encodeURIComponent(`to:${to}`)}`);
    expect(response.ok).toBe(true);
    mail = await response.text();
  }).toPass({ timeout: 5_000 });
  return { code: /\b\d{6}\b/.exec(mail.replace(/https?:\S+/g, ""))![0], link: /https?:[^"\s]+verify[^"\s]+/.exec(mail)![0].replaceAll("&amp;", "&") };
}

export async function askForEmail(page: Page, email: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Email" }).fill(email);
  await dialog.getByRole("button", { name: "Email me" }).click();
  await expect(dialog.getByRole("heading", { name: "Check your email" })).toBeFocused();
}
export async function enterCode(page: Page, email: string) {
  await page.getByLabel("Code").fill((await readEmail(email)).code);
  await page.getByRole("button", { name: "Continue" }).click();
}
export async function giveName(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill(name);
  await dialog.getByLabel("I’m 18 or older").check();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toBeHidden();
}
/** A separate person with their own browser. */
export async function join(browser: Browser, name: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  const email = address(name);
  await page.goto("/home");
  await page.getByRole("banner").getByRole("button", { name: "Sign in" }).click();
  await askForEmail(page, email);
  await enterCode(page, email);
  await giveName(page, name);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(`Hello, ${name}`);
  return page;
}
export async function publish(page: Page, title: string, capacity = "2") {
  await page.goto("/create");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Where to meet").fill("The main gate");
  await page.getByLabel("People, including you").fill(capacity);
  await page.getByRole("button", { name: "Preview plan" }).click();
  await page.getByRole("button", { name: "Publish plan" }).dblclick();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  return new URL(page.url()).pathname;
}
/** Moves time along for one plan, which nobody can do through the app. */
export const sql = (text: string) => execFileSync("psql", ["-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", DATABASE_URL!, "-c", text], { encoding: "utf8" });
export const finish = (path: string) =>
  sql(`update public.stages set starts_at = starts_at - interval '30 days', ends_at = ends_at - interval '30 days' where plan_id = ${Number(path.split("/").at(-1))};
       update public.plans set ends_at = ends_at - interval '30 days' where id = ${Number(path.split("/").at(-1))}`);
