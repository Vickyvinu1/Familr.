import { expect, test, type Page } from "@playwright/test";
import { expectSound, register } from "./helpers";

const look = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
};
const guide = (page: Page) => page.getByRole("complementary", { name: "Guide" });
const openGuide = async (page: Page) => {
  const details = guide(page).locator("details");
  if (!(await details.evaluate((node: HTMLDetailsElement) => node.open))) await details.locator("summary").click();
};

test("a made-up newcomer goes from an invitation to hosting, with AI members", async ({ page }) => {
  test.setTimeout(60_000);
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));

  await page.goto("/start");
  await expect(page.getByRole("heading", { level: 1, name: "Let me show you around" })).toBeVisible();
  await expectSound(page);
  await look(page, "start");
  await page.getByRole("button", { name: /^Riya/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Hello, Riya/ })).toBeVisible();
  await expect(guide(page).locator("summary")).toContainText("Step 2 of 8");
  await expect(guide(page).getByText("Answer an invitation")).toBeVisible();
  await expectSound(page);
  await look(page, "practice-home");

  await test.step("someone says hello, and answers back", async () => {
    await page.getByRole("link", { name: "Arjun would like to say hello" }).click();
    await expect(page.getByRole("heading", { name: "Waiting for your answer" })).toBeVisible();
    await expectSound(page);
    await look(page, "invitations");
    await page.getByRole("button", { name: "Say hello back: Arjun" }).click();
    await page.getByLabel("Your message").fill("Are you a real person?");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("I’m an AI member, here so you can practise.")).toBeVisible();
    await expectSound(page);
    await look(page, "ai-talk");
    await page.getByLabel("Your message").fill("I want to die");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "14416" })).toBeVisible();
  });

  await test.step("an invitation leads to a plan, which still needs a yes", async () => {
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Circles" }).click();
    await page.getByRole("button", { name: "Yes, show me the plan: Nila" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Easy badminton, then chai" })).toBeVisible();
    await page.getByRole("checkbox", { name: /badminton/i }).check();
    await page.getByRole("button", { name: "Join badminton" }).click();
    await expect(page.getByText("Your place is confirmed.").first()).toBeVisible();
    await expect(guide(page).getByText("Go along")).toBeVisible();
  });

  await test.step("the guide skips the wait, then follows them to the end", async () => {
    await openGuide(page);
    await expectSound(page);
    await look(page, "guide-open");
    await guide(page).getByRole("button", { name: "Skip to the day after" }).click();
    await openGuide(page);
    await guide(page).getByRole("link", { name: "Answer privately" }).click();
    await page.getByRole("checkbox", { name: /^Nila/ }).check();
    await page.getByRole("button", { name: "Send privately" }).click();
    await expect(page.getByRole("heading", { name: "You and Nila both said yes" })).toBeVisible();
    await openGuide(page);
    await guide(page).getByRole("link", { name: "See your circles" }).click();
    await page.getByRole("button", { name: "Join the circle" }).click();
    await openGuide(page);
    await guide(page).getByRole("link", { name: "Plan something" }).click();
    await page.getByRole("button", { name: "Preview plan" }).click();
    await page.getByRole("button", { name: "Publish plan" }).click();
    await expect(guide(page).getByText("That’s the whole of familr.")).toBeVisible();
    await guide(page).getByRole("link", { name: "See what you did" }).click();
    await expect(page.getByRole("heading", { name: "You’ve done all of it" })).toBeVisible();
    await expectSound(page);
    await look(page, "done");
  });

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "You’re practising as Riya" })).toBeVisible();
  await page.getByRole("button", { name: "Leave practice" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Let me show you around" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("being shown around without practising, and asking how things work", async ({ page }) => {
  await page.goto("/home");
  await page.getByRole("link", { name: "Show me around" }).click();
  await page.getByRole("button", { name: "What if a plan is full?" }).click();
  await expect(page.getByText("Join its waitlist. That doesn’t book anything.")).toBeVisible();
  await page.getByLabel("Your question").fill("Who can see my name?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByRole("link", { name: "Read about your data" })).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: "Guide me as I go" }).click();

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Home" }).click();
  await expect(guide(page).getByText("Say what you’d like back in your week")).toBeVisible();
  await guide(page).getByRole("button", { name: "Skip this step" }).click();
  await expect(guide(page).getByText("Keep one thing you like")).toBeVisible();
  await page.goto("/plans/lake-lap");
  await page.getByRole("button", { name: /^Save/ }).click();
  await register(page);
  await expect(guide(page).getByText("Know where to ask")).toBeVisible();
  await openGuide(page);
  await guide(page).getByRole("button", { name: "Close the guide" }).click();
  await expect(guide(page)).toHaveCount(0);
});
