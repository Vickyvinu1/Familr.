import { expect, test } from "@playwright/test";
import { demo, expectSound, register } from "./helpers";

test("from first question to a repeat plan", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));

  await page.goto("/");
  await expectSound(page);
  await page.getByLabel("A sport to play, starting with badminton").check();
  await page.getByText("Add your area, company, budget or free time").click();
  await page.getByLabel("Area").selectOption("hsr");
  await page.getByLabel("Company").selectOption("small");
  await page.getByRole("button", { name: "Show what fits" }).click();

  await expect(page).toHaveURL(/interest=badminton&area=hsr&with=small/);
  await expectSound(page);
  await page.getByRole("link", { name: "Saturday badminton for beginners" }).click();
  await expect(page.getByText("It’s in HSR Layout, the area you chose.")).toBeVisible();
  await expectSound(page);

  await test.step("a guest registers, and the waitlist request continues", async () => {
    await page.getByRole("button", { name: "Join waitlist" }).click();
    await expectSound(page);
    await page.getByRole("dialog").getByRole("button", { name: "Continue" }).click();
    await expect(page.getByLabel("First name")).toBeFocused();
    await register(page);
    await expect(page.getByText("You’re on the waitlist. Your place isn’t confirmed yet.")).toBeVisible();
  });

  await test.step("an offered place still needs a yes, and breakfast is separate", async () => {
    await demo(page, "Open a place in badminton");
    await expect(page.getByText("A place has opened. It’s yours if you confirm.")).toBeVisible();
    await page.getByRole("button", { name: "Confirm my place" }).click();
    await expect(page.getByText("Your place is confirmed.")).toHaveCount(1);
    await page.getByLabel("Add breakfast").check();
    await page.getByRole("button", { name: "Join breakfast" }).click();
    await expect(page.getByText("Your place is confirmed.")).toHaveCount(2);
    await expectSound(page);
  });

  await page.reload();
  await expect(page.getByText("Your place is confirmed.")).toHaveCount(2);

  await test.step("only mutual choices are revealed", async () => {
    await demo(page, /^Skip to/);
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expectSound(page);
    await page.getByRole("link", { name: "Answer or skip" }).click();
    await page.getByLabel("Arjun").check();
    await page.getByLabel("Farah").check();
    await expectSound(page);
    await page.getByRole("button", { name: "Send privately" }).click();
    await expect(page.getByRole("heading", { name: "You and Arjun both said yes" })).toBeVisible();
    await expect(page.getByText(/Farah.*said yes/)).toHaveCount(0);
  });

  await test.step("a circle needs a yes, then the game repeats", async () => {
    await page.getByRole("link", { name: "See your connections" }).click();
    await page.getByRole("button", { name: "Join the circle" }).click();
    await expect(page.getByRole("heading", { name: /^Your circle/ })).toBeVisible();
    await expectSound(page);
    await page.getByRole("link", { name: "Plan another one" }).click();
    await expect(page.getByLabel("Title")).toHaveValue("Another Saturday game");
    await expect(page.getByLabel("Date").first()).toHaveValue("2027-01-16");
    await expectSound(page);
    await page.getByRole("button", { name: "Preview plan" }).click();
    await expectSound(page);
    await page.getByRole("button", { name: "Publish plan" }).dblclick();
    await expect(page.getByRole("heading", { name: "Another Saturday game", level: 1 })).toBeVisible();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("link", { name: "Another Saturday game" })).toHaveCount(1);
  });
  expect(problems).toEqual([]);
});
