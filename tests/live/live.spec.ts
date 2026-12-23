import { expect, test } from "@playwright/test";
import { expectSound } from "../e2e/helpers";
import { address, askForEmail, enterCode, finish, giveName, join, publish, readEmail, sql } from "./helpers";

test("two people meet: publish, join, wait, offer, meet again, circle", async ({ browser }) => {
  const meera = await join(browser, "Meera");
  const path = await publish(meera, `Doubles ${Date.now()}`);
  await expect(meera.getByText("You’re hosting, so you have a place.")).toBeVisible();

  const guest = await (await browser.newContext()).newPage();
  await guest.goto(path);
  await expect(guest.getByText("1 place left")).toBeVisible();
  await expect(guest.getByText("Meera")).toHaveCount(0);
  await expectSound(guest);

  await test.step("a guest signs in and the join continues", async () => {
    const email = address("Asha");
    await guest.getByRole("button", { name: "Join badminton" }).click();
    await expectSound(guest);
    await guest.getByRole("dialog").getByRole("button", { name: "Email me" }).click();
    await expect(guest.getByRole("textbox", { name: "Email" })).toBeFocused();
    await askForEmail(guest, email);
    await expectSound(guest);
    await guest.getByLabel("Code").fill("000000");
    await guest.getByRole("button", { name: "Continue" }).click();
    await expect(guest.getByText("That code didn’t work.")).toBeVisible();
    await enterCode(guest, email);
    await giveName(guest, "Asha");
    await expect(guest.getByText("Your place is confirmed.")).toBeVisible();
    await expect(guest.getByRole("listitem").filter({ hasText: "Meera" })).toBeVisible();
  });
  const asha = guest;

  const dev = await join(browser, "Dev");
  await test.step("a full plan has a waitlist, and a freed place is offered", async () => {
    await dev.goto(path);
    await dev.getByRole("button", { name: "Join waitlist" }).click();
    await expect(dev.getByText("You’re on the waitlist.", { exact: false }).first()).toBeVisible();
    await asha.getByRole("button", { name: "I can’t make it" }).click();
    await asha.getByRole("button", { name: "Give it up" }).click();
    await expect(asha.getByText("Full, waitlist open")).toBeVisible();
    await dev.reload();
    await expect(dev.getByText(/It’s yours if you confirm by \d/)).toBeVisible();
    await expectSound(dev);
    await dev.getByRole("button", { name: "Confirm my place" }).click();
    await expect(dev.getByText("Your place is confirmed.")).toBeVisible();
  });

  finish(path);
  await test.step("only a mutual choice connects people", async () => {
    await dev.goto("/home");
    await dev.getByRole("link", { name: "Answer or skip" }).click();
    await dev.getByLabel("Meera").check();
    await dev.getByRole("button", { name: "Send privately" }).click();
    await expect(dev.getByRole("heading", { name: "Thanks, that’s noted" })).toBeVisible();
    await meera.goto(path);
    await expect(meera.getByText("both said yes")).toHaveCount(0);
    await meera.getByLabel("Dev").check();
    await meera.getByRole("button", { name: "Send privately" }).click();
    await expect(meera.getByRole("heading", { name: "You and Dev both said yes" })).toBeVisible();
    await meera.getByRole("link", { name: "See your connections" }).click();
    await meera.getByRole("button", { name: "Join the circle" }).click();
    await expect(meera.getByText("Only you so far.")).toBeVisible();
    await dev.goto("/circles");
    await dev.getByRole("button", { name: "Join the circle" }).click();
    await expect(dev.getByText("You and Meera.")).toBeVisible();
    await expectSound(dev);
  });
});

test("the link in the email finishes signing in, in the first tab too", async ({ context, page }) => {
  const email = address("Nila");
  await page.goto("/plans/sheelavanthakere");
  await page.getByRole("button", { name: "I went today" }).click();
  await askForEmail(page, email);
  const second = await context.newPage();
  await second.goto((await readEmail(email)).link);
  await expect(second.getByRole("heading", { name: "What should people call you?" })).toBeVisible();
  await giveName(page, "Nila");
  await expect(page.getByText("You went today.")).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.goto("/home");
  await expect(page.getByText("Familiar so far")).toBeVisible();
});

test("someone returning isn’t asked for a name again, and can leave for good", async ({ page }) => {
  const email = address("Tara");
  const signIn = async () => {
    await page.goto("/home");
    await page.getByRole("banner").getByRole("button", { name: "Sign in" }).click();
    await askForEmail(page, email);
    await enterCode(page, email);
  };
  await signIn();
  await giveName(page, "Tara");
  await expect(page.getByText(`Signed in as ${email}`)).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Already a member?" })).toBeVisible();
  await page.waitForTimeout(1_100); // The mail server allows one email a second for each address
  await signIn();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello, Tara");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Already a member?" })).toBeVisible();
  expect(sql(`select count(*) from auth.users where email = '${email}'`).trim()).toBe("0");
});

test("people with a place are told when a plan is cancelled", async ({ browser }) => {
  const host = await join(browser, "Kavya");
  const title = `Games ${Date.now()}`;
  const path = await publish(host, title, "4");
  const guest = await join(browser, "Imran");
  await guest.goto(path);
  await guest.getByRole("button", { name: "Join badminton" }).click();
  await expect(guest.getByText("Your place is confirmed.")).toBeVisible();
  await host.getByRole("button", { name: "Cancel this plan" }).click();
  await host.getByRole("button", { name: "Cancel the plan" }).click();
  await expect(host.getByRole("heading", { name: "We couldn’t find this plan" })).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("heading", { name: "The host cancelled this plan" })).toBeVisible();
  await guest.goto("/home");
  await expect(guest.getByText("Cancelled by the host")).toBeVisible();
  await guest.goto("/explore");
  await expect(guest.getByRole("link", { name: title })).toHaveCount(0);
});

test("a lost connection says so and recovers", async ({ page }) => {
  await page.route("**/rest/v1/**", (route) => route.abort());
  await page.goto("/explore");
  await expect(page.getByText("We can’t reach familr right now.")).toBeVisible({ timeout: 20_000 });
  await expectSound(page);
  await page.unroute("**/rest/v1/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("link", { name: "A lap of Agara Lake" })).toBeVisible();
  await expect(page.getByText("Prototype with fictional people")).toHaveCount(0);
});

test("an old email link says so and offers a new one", async ({ page }) => {
  await page.goto("/home#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid");
  await expect(page.getByText("That link has expired or was already used.")).toBeVisible();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Email me" })).toBeVisible();
  await expect(page).toHaveURL(/\/home$/);
});
