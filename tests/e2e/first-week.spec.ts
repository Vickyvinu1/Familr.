import { expect, test, type Page } from "@playwright/test";
import type { Event } from "../../lib/analytics/events";
import { demo, expectSound, register } from "./helpers";

// The five people in docs/Familr_Claude_Code_F01-F10.md, with fictional data. The demo starts on Thursday 7 January 2027.
// SHOTS=docs/evidence saves what each key moment looks like.
test.use({ deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  const size = page.viewportSize()!;
  await page.waitForLoadState("networkidle");
  // A message that’s passing, or the bar at the bottom, shouldn’t cover what the picture is of
  await expect(page.locator(".notice")).toHaveCount(0, { timeout: 12_000 });
  await page.setViewportSize({ ...size, height: await page.evaluate(() => document.documentElement.scrollHeight) });
  await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
  await page.setViewportSize(size);
};
const events = (page: Page) => page.evaluate(() => (window as unknown as { familrEvents?: Event[] }).familrEvents ?? []);
const results = (page: Page) => page.getByRole("status").filter({ hasText: /suggestion|Nothing/ });

test("Kavya skips the questions, walks alone and comes back", async ({ page }) => {
  await page.goto("/");
  await expectSound(page);
  await shot(page, "welcome");
  await page.getByRole("button", { name: "Skip and look around" }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await page.getByLabel("Company").selectOption("alone");
  await page.getByLabel("Budget each time").selectOption("free");
  await expect(page.getByRole("heading", { name: "With other people this week" })).toHaveCount(0);
  await expect(results(page)).toHaveText("2 suggestions: 2 on your own.");
  await page.getByRole("link", { name: "One lap of the lake" }).click();
  await expect(page.getByText("Free", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "I went today" }).click();
  await register(page, "Kavya");
  await expect(page.getByText("You went today.")).toBeVisible();
  await page.getByRole("link", { name: "Kavya, my journey" }).click();
  await expect(page.getByText("Only you can see this page.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "One lap of the lake" })).toBeVisible();
  await demo(page, /^Skip to/);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  const next = page.getByRole("listitem").filter({ hasText: "Go back to one lap of the lake?" });
  await expect(next).toBeVisible();
  await expectSound(page);
  await shot(page, "kavya-home-returning");
  await next.getByRole("link", { name: "Pick a day" }).click();
  await expect(page.getByText("You’ve been once.", { exact: false }).first()).toBeVisible();
});

test("Rohan finds badminton in HSR, minds the budget, plays and goes again", async ({ page }) => {
  await page.goto("/explore?interest=badminton&area=hsr&with=small&budget=200");
  await expect(results(page)).toHaveText("2 suggestions: 1 with other people and 1 with a waitlist.");
  await expect(page.getByText("2 places left, optional chai after")).toBeVisible();
  // Only HSR is counted. Other areas are under their own heading
  const matches = page.locator("section").filter({ has: page.getByRole("heading", { name: "With other people this week" }) });
  const others = page.locator("section").filter({ has: page.getByRole("heading", { name: "In other areas" }) });
  await expect(matches.getByRole("link")).toHaveCount(2);
  await expect(others.getByRole("link", { name: "Half an hour of wall practice" })).toBeVisible();
  await expect(others.getByRole("link", { name: "Weeknight doubles" })).toHaveCount(0);
  await expectSound(page);
  await shot(page, "rohan-explore-hsr");

  await test.step("other areas stay apart, can be put away, and going back keeps the search", async () => {
    await page.getByLabel("Budget each time").selectOption("500");
    await page.getByRole("button", { name: "Only show HSR Layout" }).click();
    await expect(page.getByRole("link", { name: "Weeknight doubles" })).toHaveCount(0);
    await page.getByRole("button", { name: /^See other areas/ }).click();
    await expect(page.getByRole("heading", { name: "In other areas" })).toBeVisible();
    await expect(results(page)).toHaveText(/^2 suggestions/);
    await shot(page, "rohan-other-areas");
    await page.getByRole("link", { name: "Weeknight doubles" }).click();
    await expect(page.getByText("It’s in Indiranagar, not HSR Layout. Check the travel time first.")).toBeVisible();
    await page.goBack();
    await expect(page.getByLabel("Area", { exact: true })).toHaveValue("hsr");
    await expect(page.getByLabel("Company")).toHaveValue("small");
    await expect(page.getByRole("heading", { name: "In other areas" })).toBeVisible();
    await page.getByLabel("Budget each time").selectOption("200");
  });

  await page.getByRole("link", { name: "Easy badminton, then chai" }).click();
  await expect(page.getByText("Mixed levels · New people are welcome")).toBeVisible();
  await expect(page.getByText("The host hasn’t said yet: how easy it is to get in.")).toBeVisible();
  await page.getByLabel("Add badminton").check();
  await page.getByLabel("Add chai").check();
  await expect(page.getByText("Together that’s about ₹230.")).toBeVisible();
  await expect(page.getByText("That’s about ₹30 more than the ₹200 you set. Without chai it’s ₹150.")).toBeVisible();
  await expectSound(page);
  await shot(page, "rohan-total-over-budget");
  await page.getByLabel("Add chai").uncheck();
  await expect(page.getByText("That’s ₹150.")).toBeVisible();
  await expect(page.getByText(/more than the ₹200/)).toHaveCount(0);

  await page.getByRole("button", { name: "Join badminton" }).click();
  await register(page, "Rohan");
  await expect(page.getByText("Your place is confirmed.")).toHaveCount(1);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.getByText("Stay for chai? After badminton on Sat, 9 Jan, 6:15–7 pm. It adds about ₹80.")).toBeVisible();
  await expectSound(page);
  await shot(page, "rohan-home-upcoming");

  await demo(page, /^Skip to/);
  await page.getByRole("link", { name: "Answer or skip" }).click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Do this again" }).click();
  // The next session of the same game, with nothing booked yet
  await expect(page).toHaveURL(/easy-badminton-2$/);
  await expect(page.getByText("Your place is confirmed.")).toHaveCount(0);
  await expect(page.getByLabel("Add badminton")).not.toBeChecked();
});

test("a full part doesn’t block the other one", async ({ page }) => {
  await page.goto("/plans/saturday-badminton-1");
  await expect(page.getByRole("button", { name: "Join waitlist" })).toBeVisible();
  await page.getByLabel("Add breakfast").check();
  await page.getByRole("button", { name: "Join breakfast" }).click();
  await register(page);
  await expect(page.getByText("Your place is confirmed.")).toHaveCount(1);
});

test("Meera asks for practical help and nothing is promised about children", async ({ page }) => {
  await page.goto("/");
  // By keyboard, each one on its own
  await page.getByText("More to choose from").click();
  const help = page.getByLabel("Help with something practical");
  await help.focus();
  await page.keyboard.press("Space");
  await page.getByLabel("Board games around a table").focus();
  await page.keyboard.press("Space");
  await expect(help).toBeChecked();
  await page.keyboard.press("Space");
  await expect(page.getByLabel("Board games around a table")).not.toBeChecked();
  await expect(help).toBeChecked();
  await page.getByRole("button", { name: "Show what fits" }).click();
  await expect(page).toHaveURL(/\/buddy$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Volunteers see what you need, not your name.")).toBeVisible();
  await expect(page.getByText("Meet in public places.", { exact: false })).toBeVisible();
  await shot(page, "meera-help");
  await page.goto("/plans/family-games-1");
  await expect(page.getByText("(120 minutes)")).toBeVisible();
  await expect(page.getByText("Families with children over five").first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/children (are )?(coming|going|attending)|kids going/i);
  await expect(page.getByText("First names are shown only to people who have a place.")).toBeVisible();
  await expectSound(page);
});

test("a local host reads what people ask for and publishes a beginner game", async ({ page }) => {
  await page.goto("/create");
  await expect(page.getByText("Totals only. Nobody here has booked anything.")).toBeVisible();
  await expect(page.getByText("5 people")).toBeVisible();
  await page.getByRole("button", { name: "Start a badminton plan in HSR Layout" }).click();
  await page.getByLabel("Title").fill("Beginner doubles, no pressure");
  await page.getByLabel("Where to meet").fill("Flat 12, Demo Towers");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByText("Choose a public place. Everyone can read this, so never a home address.")).toBeVisible();
  await page.getByLabel("Where to meet").fill("Demo hall, front desk");
  await page.getByLabel("Is it booked?").selectOption("unconfirmed");
  await page.getByText("Help someone new decide").click();
  await page.getByLabel("Skill level").selectOption("new");
  await page.getByLabel("First-timers").selectOption("yes");
  await page.getByLabel("What to bring").fill("Non-marking shoes");
  await expectSound(page);
  await shot(page, "host-create");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByText("Bring: Non-marking shoes")).toBeVisible();
  await expect(page.getByText("Not confirmed yet")).toBeVisible();
  await page.getByRole("button", { name: "Publish plan" }).click();
  await register(page, "Joseph");
  await expect(page.getByRole("heading", { name: "Beginner doubles, no pressure", level: 1 })).toBeVisible();
  await page.reload();
  for (const text of ["New or rusty", "Non-marking shoes", "New people are welcome", "Up to 6 people"]) await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
  await expect(page.getByText("The host hasn’t said yet: a landmark and how easy it is to get in.")).toBeVisible();
  await expectSound(page);
  await shot(page, "host-published");
});

test("a solo diner switches to food, and gets an honest answer", async ({ page }) => {
  await page.goto("/explore?interest=badminton&area=hsr&with=alone&budget=200");
  await expect(page.getByLabel("I’d like")).toHaveValue("badminton");
  await page.getByLabel("On", { exact: true }).selectOption("weekday-evening");
  await page.getByLabel("Activity").selectOption("food");
  await expect(page.getByLabel("I’d like")).toHaveValue("food");
  await page.getByLabel("Area", { exact: true }).selectOption("jayanagar");
  await expect(page.getByLabel("Around")).toHaveValue("jayanagar");
  await expect(page.getByLabel("On", { exact: true })).toHaveValue("weekday-evening");
  await expect(page.getByRole("listitem").filter({ hasText: "Filter coffee at the counter" })).toContainText("Any day except Monday");

  await page.getByText("Say what kind of food").click();
  await page.getByLabel("What kind of food").selectOption("home");
  await page.getByLabel("Rajasthani").check();
  await page.getByLabel("Vegetarian").check();
  await expect(page).not.toHaveURL(/rajasthani|vegetarian/i);
  await expect(page.getByRole("heading", { name: "Nothing matches all of that yet" })).toBeVisible();
  await expectSound(page);
  await shot(page, "diner-nothing-here");
  // The dosa and the coffee are a choice, with their label, and the diet stays
  await page.getByRole("button", { name: "Something local too (1)" }).click();
  await expect(page.getByRole("link", { name: "Filter coffee at the counter" })).toBeVisible();
  await expect(page.getByLabel("Vegetarian")).toBeChecked();
  await expect(page.getByLabel("Budget each time")).toHaveValue("200");
  await page.getByLabel("What kind of food").selectOption("home");
  await page.getByLabel("Area", { exact: true }).selectOption("");
  await expect(results(page)).toHaveText("1 suggestion: 1 on your own.");
  await expect(page.getByRole("link", { name: "A Rajasthani plate for one" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Check these first" })).toBeVisible();
  await expect(page.getByText("We don’t know what cuisine it serves and whether it’s vegetarian. Call to check.")).toBeVisible();
  await shot(page, "diner-rajasthani");
  await page.getByRole("link", { name: "A Rajasthani plate for one" }).click();
  await expect(page.getByText("Vegetarian (checked in a listed source)")).toBeVisible();
  await expect(page.getByText("We can’t promise food is safe for an allergy.", { exact: false })).toBeVisible();
  await expectSound(page);
});

test("a chosen area stays when the search moves on, and says so", async ({ page }) => {
  await page.goto("/explore?interest=badminton&area=hsr");
  await page.getByLabel("Around").selectOption("koramangala");
  await page.getByLabel("Budget each time").selectOption("500");
  await expect(page.getByRole("button", { name: "Use current filters" })).toHaveCount(0);
  await page.getByLabel("Area", { exact: true }).selectOption("jayanagar");
  await expect(page.getByLabel("Around")).toHaveValue("koramangala");
  await expect(page.getByText("You’re searching for Jayanagar above")).toBeVisible();
  await page.getByRole("button", { name: "Use current filters" }).click();
  await expect(page.getByLabel("Around")).toHaveValue("jayanagar");
  await page.getByRole("button", { name: "Tell hosts" }).dblclick();
  await register(page);
  await expect(page.getByText("You’ve asked for badminton around Jayanagar on Saturday mornings.")).toBeVisible();
});

test("closed days can’t be picked, and unknown hours say so", async ({ page }) => {
  await page.goto("/plans/standing-coffee");
  await page.getByText("Pick a day for it").click();
  await page.getByLabel("Day", { exact: true }).fill("2027-01-11");
  await expect(page.getByText(/Listed as closed on Mon/)).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: /^Try Tue/ }).click();
  await expect(page.getByLabel("Day", { exact: true })).toHaveValue("2027-01-12");
  await shot(page, "closed-day");
  await page.goto("/plans/wall-practice");
  await expect(page.getByText("Check hours before going", { exact: false }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/open now/i);
});

test("two interests, a search that differs, and choices that stay", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Playing badminton again").check();
  await page.getByLabel("A green place to walk").check();
  await page.getByText("More to choose from").click();
  await page.getByLabel("Meeting people, at my own pace").check();
  await page.getByRole("button", { name: "Show what fits" }).click();
  await expect(page).toHaveURL(/interest=badminton,walks/);
  await expect(page.getByRole("button", { name: "Badminton" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Walks and parks" })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Activity").selectOption("food");
  // One changed filter on Explore isn’t a new answer to what someone is looking for
  await page.goto("/");
  await expect(page.getByLabel("Playing badminton again")).toBeChecked();
  await expect(page.getByLabel("Food that tastes familiar")).not.toBeChecked();
  await page.getByRole("button", { name: "Clear my choices" }).click();
  await expect(page.getByLabel("Playing badminton again")).not.toBeChecked();
});

test("how today feels gets one idea and isn’t kept", async ({ page }) => {
  await page.goto("/home");
  await expect(page.getByRole("heading", { name: "A good next step" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find a City Buddy" })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/You went|How was/);
  await page.getByRole("button", { name: "Some quiet time" }).click();
  // One idea that isn’t on the page yet, above the list that was there
  const idea = page.locator(".mood-ideas").getByRole("heading");
  await expect(idea).toHaveCount(1);
  await expect(page.getByRole("heading", { name: await idea.innerText() })).toHaveCount(1);
  await expect(page.locator(".previews").last().getByRole("listitem")).toHaveCount(3);
  await expectSound(page);
  await shot(page, "guest-home");
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/quiet|mood/);
  await page.reload();
  await expect(page.getByRole("button", { name: "Some quiet time" })).toHaveAttribute("aria-pressed", "false");
});

test("each step is noted once, says nothing private and is marked as demo", async ({ page }) => {
  await page.goto("/explore?interest=badminton&area=hsr&with=small&budget=free");
  await expect.poll(async () => (await events(page)).map(({ name }) => name)).toEqual(["search_completed", "no_exact_match"]);
  await page.getByLabel("Budget each time").selectOption("200");
  await expect.poll(async () => (await events(page)).length).toBe(3);
  await page.getByRole("link", { name: "Easy badminton, then chai" }).click();
  await page.getByLabel("Add badminton").check();
  await page.getByRole("button", { name: "Join badminton" }).click();
  await register(page, "Rohan");
  await expect(page.getByText("Your place is confirmed.")).toHaveCount(1);
  const all = await events(page);
  const count = (name: string) => all.filter((event) => event.name === name).length;
  // One start as a guest and one as a member. Only members are counted, so a pair is never split or doubled.
  expect([count("detail_viewed"), count("join_started"), count("auth_completed"), count("join_confirmed")]).toEqual([1, 2, 1, 1]);
  expect(all.every(({ mode }) => mode === "demo")).toBe(true);
  expect(JSON.stringify(all)).not.toMatch(/Rohan|hsr/i);
  expect(new Set(all.map(({ id }) => id)).size).toBe(all.length);
});
