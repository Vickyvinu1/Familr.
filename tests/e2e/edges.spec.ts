import { expect, test } from "@playwright/test";
import { demo, expectSound, register } from "./helpers";

test("going alone works without joining anything", async ({ page }) => {
  await page.goto("/explore?with=alone&area=whitefield");
  await expect(page.getByRole("heading", { name: "With other people this week" })).toHaveCount(0);
  await page.getByRole("link", { name: "The shaded avenue walk" }).click();
  await page.getByRole("button", { name: "I went today" }).click();
  await register(page);
  await expect(page.getByText("You went today.")).toBeVisible();
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Familiar so far" })).toBeVisible();
});

test("no matches still leads somewhere", async ({ page }) => {
  await page.goto("/explore?interest=badminton&budget=free");
  await expect(page.getByRole("heading", { name: "Nothing matches all of that yet" })).toBeVisible();
  await expectSound(page);
  // Nobody said where, so it asks instead of guessing
  await page.getByRole("button", { name: "Tell hosts" }).click();
  await expect(page.getByText("Choose an area first.")).toBeVisible();
  await page.getByLabel("Around").selectOption("hsr");
  await expect(page.getByText("You’re asking for badminton around HSR Layout on Saturday mornings.")).toBeVisible();
  await page.getByRole("button", { name: "Tell hosts" }).click();
  await register(page);
  await expect(page.getByText("You’ve told hosts about this one.")).toBeVisible();
  await page.getByRole("link", { name: "Create", exact: true }).click();
  await expect(page.getByText("6 people")).toBeVisible();
  await expect(page.getByText("Fewer than 3 people")).toBeVisible();
});

test("a host sees clear mistakes and can cancel", async ({ page }) => {
  await page.goto("/create");
  await page.getByRole("button", { name: "Start a badminton plan in HSR Layout" }).click();
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByLabel("Title")).toBeFocused();
  await page.getByLabel("Title").fill("Easy doubles");
  await page.getByLabel("Where to meet").fill("The main gate");
  await page.getByRole("button", { name: "Add an optional second part" }).click();
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByLabel("Ends").nth(1)).toBeFocused();
  await expectSound(page);
  await page.getByLabel("Ends").nth(1).fill("10:00");
  await page.getByLabel("Where to meet").nth(1).fill("The café next door");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await page.getByRole("button", { name: "Publish plan" }).click();
  await register(page);
  await expect(page.getByRole("heading", { name: "Easy doubles", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Cancel this plan" }).click();
  await page.getByRole("button", { name: "Cancel the plan" }).click();
  await expect(page.getByRole("heading", { name: "We couldn’t find this plan" })).toBeVisible();
});

test("over and unknown plans explain themselves", async ({ page }) => {
  await page.goto("/plans/nothing-here");
  await expect(page.getByRole("heading", { name: "We couldn’t find this plan" })).toBeVisible();
  await page.goto("/plans/sunday-dosa-1");
  await demo(page, /^Skip to/);
  await expect(page.getByRole("heading", { name: "This one is over" })).toBeVisible();
});

test("unreadable or blocked storage doesn’t stop the app", async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem("familr:v1", "{broken"));
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const blocked = await context.newPage();
  await blocked.addInitScript(() => Object.defineProperty(window, "localStorage", { get() { throw new Error("blocked"); } }));
  await blocked.goto("/home");
  await expect(blocked.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the AI explanation helps, and its failure doesn’t get in the way", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/explain", (route) => {
    calls++;
    return calls === 1
      ? route.fulfill({ status: 502, json: { error: "unavailable" } })
      : route.fulfill({ json: { suits: "It’s an easy game.", consider: "It starts early." } });
  });
  await page.goto("/plans/saturday-badminton-1");
  await page.getByRole("button", { name: "Talk me through it" }).click();
  await expect(page.getByText("The notes above still apply.")).toBeVisible();
  await page.getByRole("button", { name: "Talk me through it" }).click();
  await expect(page.getByText("It starts early.")).toBeVisible();
  await expect(page.getByText("Written by AI")).toBeVisible();
});

test("the keyboard alone is enough to join", async ({ page }) => {
  await page.goto("/plans/lake-walk-1");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.getByRole("button", { name: "Join walk" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "Join walk" })).toBeFocused();
});

test("a shared link’s filters carry over to the plan", async ({ page }) => {
  await page.goto("/explore?area=jayanagar&budget=200");
  await expect(page.getByRole("listitem").filter({ hasText: "3 places left" }).getByText("Jayanagar").first()).toBeVisible();
  await page.getByRole("link", { name: "A slow Sunday dosa" }).click();
  await expect(page.getByText("₹180 is within your budget.")).toBeVisible();
});

test("Join with nothing chosen asks for a choice, not a name", async ({ page }) => {
  await page.goto("/plans/saturday-badminton-2");
  // Playwright waits for aria-disabled buttons, but people can still press them.
  await page.getByRole("button", { name: "Join", exact: true }).click({ force: true });
  await expect(page.getByText("Choose at least one part to join.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the live site's second address leads to the one people sign in at", async ({ request }) => {
  const from = (host: string, path: string) => request.get(path, { headers: { host }, maxRedirects: 0 });
  const moved = await from("familr-live.vercel.app", "/explore?interest=badminton");
  expect(moved.status()).toBe(307);
  expect(moved.headers().location).toBe("https://familr-live-tru-light.vercel.app/explore?interest=badminton");
  expect((await from("familr-live.vercel.app", "/")).headers().location).toMatch(/^https:\/\/familr-live-tru-light\.vercel\.app\/?$/);
  for (const host of ["familr-live-tru-light.vercel.app", "familr-staging-tru-light.vercel.app"]) expect((await from(host, "/home")).status()).toBe(200);
});
