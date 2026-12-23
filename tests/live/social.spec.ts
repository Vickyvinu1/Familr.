import { expect, test } from "@playwright/test";
import { expectSound } from "../e2e/helpers";
import { join, publish, sql } from "./helpers";

/** Staff are added by hand, never through the app */
const makeStaff = (name: string) => sql(`insert into private.staff select id from public.profiles where first_name = '${name}' on conflict do nothing`);

test("a question gets an answer, and the answer counts", async ({ browser }) => {
  const asker = await join(browser, "Lata");
  const body = `Where can I buy a bus pass? ${Date.now()}`;
  await asker.goto("/community");
  await asker.getByRole("link", { name: "New to Bengaluru" }).click();
  await asker.getByRole("button", { name: "Join this community" }).click();
  await asker.getByLabel("Your post").fill(body);
  await asker.getByLabel("Post without my name").check();
  await asker.getByRole("button", { name: "Post", exact: true }).click();
  await expect(asker.getByText(body)).toBeVisible();

  const helper = await join(browser, "Omar");
  await helper.goto(new URL(asker.url()).pathname);
  await expect(helper.getByText(body)).toBeVisible();
  await expect(helper.getByText("Lata")).toHaveCount(0);
  await helper.getByRole("button", { name: "Join this community" }).click();
  const post = helper.getByRole("listitem").filter({ hasText: body });
  await post.getByText("Reply", { exact: true }).click();
  await post.getByLabel("Your reply").fill("At any big bus station.");
  await post.getByRole("button", { name: "Send reply" }).click();
  await expect(post.getByRole("paragraph").filter({ hasText: "At any big bus station." })).toBeVisible();
  await expectSound(helper);

  await asker.reload();
  await asker.getByRole("button", { name: "This helped" }).click();
  await expect(asker.getByText("You found this helpful")).toBeVisible();
  await helper.goto("/rewards");
  await expect(helper.getByRole("heading", { level: 1, name: "You have 10 credits" })).toBeVisible();
  await expectSound(helper);
  await helper.goto("/journey");
  await expect(helper.getByText("20 experience points.")).toBeVisible();
  await expectSound(helper);

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(new URL(asker.url()).pathname);
  await expect(guest.getByText(body)).toBeVisible();
  await expect(guest.getByText("Omar")).toHaveCount(0);
});

test("a buddy is checked, both agree, then they can talk", async ({ browser }) => {
  const staff = await join(browser, "Safiya");
  makeStaff("Safiya");
  const buddy = await join(browser, "Bela");
  await buddy.goto("/buddy");
  await buddy.getByText("Become a City Buddy").click();
  await buddy.getByLabel("Getting around").check();
  await buddy.getByLabel("HSR Layout").last().check();
  await buddy.getByLabel("Saturday mornings").last().check();
  await buddy.getByLabel(/about you|yourself|say/i).last().fill("Ten years here.");
  await buddy.getByRole("checkbox").last().check();
  await buddy.getByRole("button", { name: /apply|send|volunteer/i }).last().click();
  await expect(buddy.getByText("Thanks for applying.")).toBeVisible();

  await staff.goto("/journey");
  await staff.getByRole("link", { name: "Open the safety desk" }).click();
  const item = staff.getByRole("listitem").filter({ hasText: "Ten years here." }).first();
  await item.getByRole("button", { name: "Approve" }).click();
  await item.getByRole("button", { name: "Yes, approve" }).click();
  await expect(staff.getByText("They can see requests now.")).toBeVisible();
  await expectSound(staff);

  const asker = await join(browser, "Chitra");
  await asker.goto("/desk");
  await expect(asker.getByRole("heading", { name: "This page is for the safety team" })).toBeVisible();
  await asker.goto("/buddy");
  await asker.getByLabel("It’s about").selectOption("transport");
  await asker.getByLabel("In a sentence or two").fill("Which bus goes to work?");
  await asker.getByRole("button", { name: "Ask for a buddy" }).click();
  await expect(asker.getByText("Looking for someone who can help.")).toBeVisible();

  await buddy.reload();
  await expect(buddy.getByText("Which bus goes to work?")).toBeVisible();
  await expect(buddy.getByText("Chitra")).toHaveCount(0);
  await buddy.getByRole("button", { name: "Offer to help" }).click();
  await expect(buddy.getByText("You’ve offered.")).toBeVisible();
  await asker.goto("/home");
  await asker.getByRole("link", { name: "Bela has offered to help you" }).click();
  await asker.getByRole("button", { name: "Yes, please" }).click();
  await asker.getByRole("link", { name: "Talk to Bela" }).click();
  await asker.getByLabel("Your message").fill("Hello, is Tuesday good?");
  await asker.getByRole("button", { name: "Send", exact: true }).click();
  await expect(asker.getByRole("paragraph").filter({ hasText: "Hello, is Tuesday good?" })).toBeVisible();
  await buddy.goto("/home");
  await expect(buddy.getByText("1 new")).toBeVisible();
  await buddy.getByRole("link", { name: "Chitra" }).click();
  await expect(buddy.getByText("Hello, is Tuesday good?")).toBeVisible();
  await expectSound(buddy);
  await expect(async () => {
    await buddy.goto("/home");
    await expect(buddy.getByText("1 new")).toHaveCount(0, { timeout: 1_000 });
  }).toPass({ timeout: 8_000 });
});

test("after a plan: thanks arrive, and an absence can be answered", async ({ browser }) => {
  const host = await join(browser, "Gauri");
  const path = await publish(host, `Morning game ${Date.now()}`, "4");
  const guest = await join(browser, "Hari");
  await guest.goto(path);
  await guest.getByRole("button", { name: "Join badminton" }).click();
  await expect(guest.getByText("Your place is confirmed.")).toBeVisible();
  const id = Number(path.split("/").at(-1));
  sql(`update public.stages set starts_at = now() - interval '3 hours', ends_at = now() - interval '2 hours' where plan_id = ${id}; update public.plans set ends_at = now() - interval '2 hours' where id = ${id}`);
  await guest.reload();
  await guest.getByText("Thank someone").click();
  await guest.getByLabel("What they did").fill("You brought spare shoes.");
  await guest.getByRole("button", { name: "Send thanks" }).click();
  await expect(guest.getByText("Your thank-you is on its way.")).toBeVisible();
  await host.goto("/journey");
  await expect(host.getByText("You brought spare shoes.").first()).toBeVisible();
  await host.goto(path);
  await host.getByText("Did someone not turn up?").click();
  await host.getByRole("button", { name: "Didn’t come" }).click();
  await host.getByRole("button", { name: "They didn’t come" }).click();
  await expect(host.getByText("Marked as absent")).toBeVisible();
  await guest.goto("/journey");
  await guest.getByRole("button", { name: "I was there" }).click();
  await expect(guest.getByText("It no longer counts.")).toBeVisible();
  await expect(guest.getByRole("button", { name: "I was there" })).toHaveCount(0);
});

test("settings, a planned outing and a weekly plan are kept", async ({ browser }) => {
  const page = await join(browser, "Isha");
  await page.goto("/plans/agara-lake");
  await expect(page.getByText("6–10 am and 4–7 pm every day")).toBeVisible();
  await page.getByText("Pick a day for it").click();
  await page.getByRole("button", { name: "Add to my week" }).click();
  await expect(page.getByText(/^On your week for/)).toBeVisible();
  await expectSound(page);
  await page.goto("/journey");
  await page.getByLabel("A line about you (optional)").fill("New here in June");
  await page.getByLabel("What keeps you going").selectOption("impact");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("A line about you (optional)")).toHaveValue("New here in June");
  await page.goto("/create");
  await expect(page.getByLabel("Kind of plan").getByRole("option")).toHaveCount(2);
  await page.getByLabel("Title").fill(`Every week ${Date.now()}`);
  await page.getByLabel("Where to meet").fill("The main gate");
  await page.getByLabel("Repeat it").selectOption("2");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await page.getByRole("button", { name: "Publish plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /^Every week/ })).toBeVisible();
  await page.goto("/home");
  await expect(page.locator("main").getByRole("link", { name: /^Every week/ })).toHaveCount(2);
  await expect(page.getByRole("link", { name: "A lap of Agara Lake" }).first()).toBeVisible();
  await expectSound(page);
});
