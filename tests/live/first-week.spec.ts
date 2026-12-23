import { expect, test, type Page } from "@playwright/test";
import { expectSound } from "../e2e/helpers";
import { address, askForEmail, enterCode, giveName, join, publish, readEmail, sql } from "./helpers";

const idOf = (path: string) => Number(path.split("/").at(-1));
const held = (path: string) => sql(`select count(*) from public.places join public.stages on stages.id = stage_id where plan_id = ${idOf(path)} and status = 'confirmed'`).trim();
const kept = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key.startsWith("familr"))));

/** Badminton for ₹150 and chai for ₹80, with everything a first-timer might ask */
async function publishGame(page: Page, title: string) {
  await page.goto("/create");
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Where to meet").fill("The ticket window");
  await page.getByLabel("Is it booked?").selectOption("booked");
  await page.getByLabel("Cost").selectOption("share");
  await page.getByLabel("Amount each, in ₹").fill("150");
  await page.getByRole("button", { name: "Add an optional second part" }).click();
  await page.getByLabel("What it is").nth(1).fill("Chai");
  await page.getByLabel("Ends").nth(1).fill("10:00");
  await page.getByLabel("Where to meet").nth(1).fill("The stall next door");
  await page.getByLabel("Amount each, in ₹").nth(1).fill("80");
  await page.getByText("Help someone new decide").click();
  await page.getByLabel("Skill level").selectOption("new");
  await page.getByLabel("First-timers").selectOption("yes");
  await page.getByLabel("What to bring").fill("Non-marking shoes");
  await page.getByLabel("How to find you").fill("By the notice board");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByText("Look for: By the notice board")).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: "Publish plan" }).click();
  await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  return new URL(page.url()).pathname;
}

test("two people reach for the last place, and one gets it", async ({ browser }) => {
  const host = await join(browser, "Meera");
  const path = await publish(host, `Last place ${Date.now()}`);
  const both = [await join(browser, "Asha"), await join(browser, "Dev")];
  for (const page of both) await page.goto(path);
  // Hold each request until both have been sent, so neither screen can learn the outcome before pressing
  let release = () => {};
  const bothSent = new Promise<void>((resolve) => (release = resolve));
  let sent = 0;
  for (const page of both) {
    await page.route("**/rpc/confirm_places", async (route) => {
      if (++sent === 2) release();
      await bothSent;
      await route.continue();
    });
  }
  await Promise.all(both.map((page) => page.getByRole("button", { name: "Join badminton" }).click()));
  await expect(async () => {
    const sees = await Promise.all(both.map(async (page) => [await page.getByText("Your place is confirmed.").count(), await page.getByText("so nothing was booked").count()].join()));
    expect(sees.sort()).toEqual(["0,1", "1,0"]);
  }).toPass({ timeout: 6_000 });
  expect(held(path)).toBe("2");
});

test("what a host says reaches a guest, who finishes in the tab their email opens", async ({ browser }) => {
  const host = await join(browser, "Kavya");
  const path = await publishGame(host, `Beginner game ${Date.now()}`);
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(path);
  for (const text of ["New or rusty", "New people are welcome", "Non-marking shoes", "By the notice board"]) await expect(page.getByText(text).first()).toBeVisible();
  await expect(page.getByText("The host hasn’t said yet: how easy it is to get in.")).toBeVisible();
  await expect(page.getByText("Kavya")).toHaveCount(0);
  await page.getByLabel("Add badminton").check();
  await expect(page.getByText("That’s ₹150.")).toBeVisible();
  await page.getByLabel("Add chai").check();
  await expect(page.getByText("Together that’s about ₹230.")).toBeVisible();
  await page.getByLabel("Add chai").uncheck();
  await expectSound(page);

  const email = address("Rohan");
  await page.getByRole("button", { name: "Join badminton" }).click();
  await askForEmail(page, email);
  const { link } = await readEmail(email);
  // The first tab is gone, as when an email app takes over
  await page.close();
  const second = await context.newPage();
  await second.goto(link);
  await expect(second.getByText("We’ll finish what you started right after this.")).toBeVisible();
  await giveName(second, "Rohan");
  await expect(second).toHaveURL(new RegExp(`${path}$`));
  await expect(second.getByText("Your place is confirmed.")).toHaveCount(1);
  // Only the part they chose, and only once
  await expect(second.getByLabel("Add chai")).toBeVisible();
  expect(held(path)).toBe("3");
  expect(await kept(second)).not.toContain("familr:intent");
  await second.reload();
  await expect(second.getByText("Your place is confirmed.")).toHaveCount(1);
});

test("a price that changes while someone signs in has to be agreed again", async ({ browser }) => {
  const host = await join(browser, "Imran");
  const path = await publishGame(host, `Changing game ${Date.now()}`);
  const page = await (await browser.newContext()).newPage();
  const email = address("Nila");
  await page.goto(path);
  await page.getByLabel("Add badminton").check();
  await page.getByRole("button", { name: "Join badminton" }).click();
  await askForEmail(page, email);
  sql(`update public.stages set amount_rupees = 190 where plan_id = ${idOf(path)} and position = 1`);
  await enterCode(page, email);
  await giveName(page, "Nila");
  await expect(page.getByText("The time or cost of badminton has changed, so nothing was booked.")).toBeVisible();
  expect(held(path)).toBe("2");
  await expect(page.getByText("₹190 each, shared cost")).toBeVisible();
  await page.getByRole("button", { name: "Join badminton" }).click();
  await expect(page.getByText("Your place is confirmed.")).toBeVisible();
  expect(held(path)).toBe("3");
});

test("a code that has run out says so, and a new one works", async ({ page }) => {
  const email = address("Tara");
  await page.goto("/home");
  await page.getByRole("banner").getByRole("button", { name: "Sign in" }).click();
  await askForEmail(page, email);
  const { code } = await readEmail(email);
  sql(`update auth.users set confirmation_sent_at = now() - interval '2 days', recovery_sent_at = now() - interval '2 days' where email = '${email}'`);
  await page.getByLabel("Code").fill(code);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("That code didn’t work.")).toBeVisible();
  await page.getByRole("button", { name: "Use another email or send again" }).click();
  await askForEmail(page, email);
  await expect.poll(async () => (await readEmail(email)).code).not.toBe(code);
  await enterCode(page, email);
  await giveName(page, "Tara");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello, Tara");
});

test("one request to hosts, however often it’s pressed, and nothing left after signing out", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const email = address("Farah");
  await page.goto("/explore?interest=food&area=whitefield&with=alone");
  await page.getByText("Say what kind of food").click();
  await page.getByLabel("Rajasthani").check();
  await page.getByLabel("Jain").check();
  await expect(page).not.toHaveURL(/rajasthani|jain/i);
  await page.getByRole("button", { name: "Keep these as my usual choices" }).click();
  await page.getByRole("button", { name: "Tell hosts" }).dblclick();
  await askForEmail(page, email);
  await enterCode(page, email);
  await giveName(page, "Farah");
  await expect(page.getByText("You’ve told hosts about this one.")).toBeVisible();
  expect(sql(`select count(*) from public.demand join auth.users on id = member_id where email = '${email}'`).trim()).toBe("1");

  await page.goto("/plans/sheelavanthakere");
  await page.getByRole("button", { name: "I went today" }).click();
  await expect(page.getByText("You went today.")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/journey");
  await expect(other.getByText("Round Sheelavanthakere")).toBeVisible();
  await page.goto("/home");
  expect(await kept(page)).toContain("jain");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Already a member?" })).toBeVisible();
  for (const each of [page, other]) {
    await expect(each.getByText("Farah")).toHaveCount(0);
    await expect(each.getByText(/You went today|You’ve been once/)).toHaveCount(0);
    expect(await kept(each)).not.toMatch(/jain|rajasthani|whitefield/);
  }
  await expect(other.getByText("Round Sheelavanthakere")).toHaveCount(0);
});

test("a closed day can’t be chosen, and a day that becomes closed is flagged but not moved", async ({ browser }, { project }) => {
  // Each size has its own person, because the database is asked for them by name
  const name = project.name === "phone" ? "Joseph" : "Josephine";
  const page = await join(browser, name);
  await page.goto("/explore?interest=food&with=alone");
  await expect(page.getByRole("listitem").filter({ hasText: "Breakfast at MTR in HSR" })).toContainText("Any day except Monday");
  await page.getByRole("link", { name: "Breakfast at MTR in HSR" }).click();
  await page.getByText("Pick a day for it").click();
  const monday = sql("select to_char(d, 'YYYY-MM-DD') from generate_series(now() at time zone 'Asia/Kolkata' + interval '1 day', now() at time zone 'Asia/Kolkata' + interval '7 days', interval '1 day') d where extract(dow from d) = 1").trim();
  await page.getByLabel("Day", { exact: true }).fill(monday);
  await expect(page.getByText(/Listed as closed on Mon/)).toBeVisible();
  await page.getByRole("button", { name: "Add to my week" }).click();
  await expect(page.getByText("It’s listed as closed that day.")).toBeVisible();
  await page.getByRole("button", { name: /^Try Tue/ }).click();
  await page.getByRole("button", { name: "Add to my week" }).click();
  await expect(page.getByText(/^On your week for Tue/)).toBeVisible();
  // As if it had been planned before anyone knew
  sql(`alter table private.intentions disable trigger check_open_day; update private.intentions set on_date = '${monday}' where member_id = (select id from public.profiles where first_name = '${name}' order by created_at desc limit 1); alter table private.intentions enable trigger check_open_day`);
  await page.goto("/home");
  await expect(page.getByText("Breakfast at MTR in HSR needs another day.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "Choose another day" }).click();
  await expect(page.getByText(/^On your week for Mon/)).toBeVisible();
  await page.getByRole("button", { name: /^Move it to/ }).click();
  await expect(page.getByText(/^On your week for Mon/)).toHaveCount(0);
  await expect(page.getByText(/^On your week for/)).toHaveCount(1);
});

test("made-up plans can’t be found or joined once they’re closed", async ({ browser, page }, { project }) => {
  // The switch is one for the whole database, so only one run touches it
  test.skip(project.name !== "phone");
  const title = `Made-up walk ${Date.now()}`;
  const host = await join(browser, "Demo");
  const path = await publish(host, title, "4");
  sql(`update public.plans set origin = 'demo' where id = ${idOf(path)}`);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "We couldn’t find this plan" })).toBeVisible();
  await page.goto("/explore?interest=badminton&budget=free&area=whitefield");
  await expect(page.getByRole("link", { name: title })).toHaveCount(0);
  // An empty neighbourhood still leads somewhere
  await expect(page.getByRole("link", { name: "Make a plan others can join" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Tell hosts" })).toBeVisible();
  sql("update private.switches set is_on = true where name = 'demo_plans_open'");
  try {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
  } finally {
    sql("update private.switches set is_on = false where name = 'demo_plans_open'");
  }
});
