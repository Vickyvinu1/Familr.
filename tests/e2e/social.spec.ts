import { expect, test, type Page } from "@playwright/test";
import { demo, expectSound, register } from "./helpers";

/** Links inside details etc. are checked by role, so this only moves and waits */
async function open(page: Page, path: string, heading: string | RegExp) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}
const look = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${test.info().project.name}-${name}.png`, fullPage: true });
};

test("asking a community, and thanking the person who helped", async ({ page }) => {
  await open(page, "/community", "Ask, share, or help someone out");
  await expectSound(page);
  await look(page, "communities");
  await page.getByRole("link", { name: "New to Bengaluru" }).click();
  await expect(page.getByText("I’ve turned down two invitations")).toBeVisible();
  await page.getByRole("button", { name: "Join this community" }).click();
  await register(page);
  await page.getByLabel("Your post").fill("Where do people buy a bus pass?");
  await page.getByLabel("Post without my name").check();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Question from you, without your name" })).toBeVisible();
  await expectSound(page);
  await look(page, "community");
  await demo(page, /^Skip to/);
  await page.getByRole("button", { name: "This helped" }).click();
  await expect(page.getByText("You found this helpful")).toBeVisible();

  await page.getByLabel("Something wrong?").last().click();
  await page.getByText("Report this post").last().click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Nobody you’ve reported is told it was you.")).toBeVisible();
  await expectSound(page);
});

test("a City Buddy needs two yeses, then the request closes", async ({ page }) => {
  await open(page, "/buddy", "A hand with one practical thing");
  await page.getByLabel("In a sentence or two").fill("Finding a fruit market I can walk to.");
  await page.getByRole("button", { name: "Ask for a buddy" }).click();
  await register(page);
  await expect(page.getByText("Looking for someone who can help.")).toBeVisible();
  await demo(page, /^Skip to/);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Imran has offered to help you" }).click();
  await expectSound(page);
  await look(page, "buddy");
  await page.getByRole("button", { name: "Yes, please" }).click();
  await page.getByRole("link", { name: "Talk to Imran" }).click();
  await expect(page.getByText("Happy to help with this.")).toBeVisible();
  await page.getByLabel("Your message").fill("Wednesday evening?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByText("Wednesday evening?")).toBeVisible();
  await expect(page.getByLabel("Your message")).toHaveValue("");
  await expectSound(page);
  await look(page, "talk");
  await page.goBack();
  await page.getByRole("button", { name: "It’s sorted" }).click();
  await expect(page.getByText("Sorted.", { exact: true })).toBeVisible();
});

test("a solo week, from idea to journey and credits", async ({ page }) => {
  await open(page, "/home", /What do you feel like/);
  await page.goto("/explore?with=alone&area=whitefield");
  await page.getByRole("link", { name: "The shaded avenue walk" }).click();
  await page.getByRole("button", { name: "I went today" }).click();
  await register(page);
  await page.getByText("Pick a day for it").click();
  await page.getByRole("button", { name: "Add to my week" }).click();
  await expect(page.getByText(/^On your week for/)).toBeVisible();
  await expectSound(page);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A few ideas for your week" })).toBeVisible();
  await expectSound(page);
  await look(page, "home");

  await page.getByRole("link", { name: "Asha, my journey" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "You’ve made a start" })).toBeVisible();
  await expect(page.getByText("5 experience points.")).toBeVisible();
  await page.getByRole("button", { name: "Try “Find a regular place”" }).click();
  await expect(page.getByText(/1 of 3 so far/)).toBeVisible();
  await page.getByLabel("What keeps you going").selectOption("impact");
  await page.getByLabel("Suggest things for my week on Home").uncheck();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText("Ways to help, whenever you like");
  await expectSound(page);
  await look(page, "journey");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "A few ideas for your week" })).toHaveCount(0);

  await open(page, "/rewards", /Credits come from/);
  await page.getByRole("button", { name: "Use Pay It Forward" }).first().click();
  await expect(page.getByText(/^DEMO/)).toBeVisible();
  await expectSound(page);
  await look(page, "rewards");
});

test("after a plan: thanks, feedback and a report each go their own way", async ({ page }) => {
  await page.goto("/plans/lake-walk-1");
  await page.getByRole("button", { name: "Join walk" }).click();
  await register(page);
  await page.getByRole("link", { name: "Talk to the group" }).click();
  await expect(page.getByText("Everyone in it can read this.")).toBeVisible();
  await page.goBack();
  await demo(page, /^Skip to/);
  await page.getByText("Thank someone").click();
  await page.getByLabel("What they did").fill("You waited for me at the gate.");
  await page.getByRole("button", { name: "Send thanks" }).click();
  await page.getByText(/^Help .* make it better$/).click();
  await page.getByLabel("What would have made it better?").fill("A map pin.");
  await page.getByRole("button", { name: "Send feedback" }).click();
  await expect(page.getByText("Your feedback is with the host.")).toBeVisible();
  await page.getByText("Something didn’t feel right?").click();
  await page.getByText(/^Report /).first().click();
  await expectSound(page);
  await look(page, "after");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("Nobody you’ve reported is told it was you.")).toBeVisible();
});

test("a verified creator sets a price and gives places away", async ({ page }) => {
  await open(page, "/creator", "Teach or host something you’re good at");
  await expectSound(page);
  await page.getByLabel("What you’d teach or host").fill("Clay cups");
  await page.getByLabel("Your experience with it").fill("Six years of evening classes.");
  await page.getByLabel(/^I’m applying as an individual/).check();
  await page.getByRole("button", { name: "Send application" }).click();
  await register(page);
  await expect(page.getByRole("heading", { name: "We’re looking at your application" })).toBeVisible();
  await demo(page, /^Skip to/);
  await page.getByRole("link", { name: "Plan an experience" }).click();
  await page.getByLabel("Kind of plan").selectOption("paid");
  await page.getByLabel("Title").fill("Make a clay cup");
  await page.getByLabel("Where to meet").fill("The demo studio");
  await page.getByLabel("Your price each, in ₹").fill("600");
  await page.getByLabel("Repeat it").selectOption("2");
  await expectSound(page);
  await look(page, "create");
  await page.getByRole("button", { name: "Preview plan" }).click();
  await expect(page.getByText("Repeats every week, 2 times in all.")).toBeVisible();
  await page.getByRole("button", { name: "Publish plan" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make a clay cup" })).toBeVisible();
  await expect(page.getByText(/^Paid experience hosted by you/)).toBeVisible();
  await expect(page).toHaveURL(/yours-1$/);
  await expectSound(page);
});

test("a price keeps nobody out, and the desk decides", async ({ page }) => {
  await page.goto("/plans/block-printing-1");
  await expect(page.getByText("₹900 each, set by the creator").first()).toBeVisible();
  await page.getByRole("button", { name: "Take a free place" }).click();
  await register(page);
  await expect(page.getByText("Your free place is confirmed.")).toBeVisible();
  await expectSound(page);
  await look(page, "paid");
  await demo(page, /^Skip to/);
  await page.getByRole("complementary", { name: "Prototype controls" }).locator("summary").click();
  await page.getByRole("link", { name: "Open the safety desk" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Safety desk" })).toBeVisible();
  await expectSound(page);
  await look(page, "desk");
  await page.getByRole("button", { name: "Remove it" }).click();
  await page.getByRole("button", { name: "Yes, remove it" }).click();
  await expect(page.getByRole("heading", { name: "Reported post, selling" })).toHaveCount(0);
});

test("the companion matches plain words to what’s here", async ({ page }) => {
  await open(page, "/ask", "What do you feel like doing?");
  await expectSound(page);
  await page.getByLabel("What you’re after").fill("I want to play badminton with people");
  await page.getByRole("button", { name: "Suggest something" }).click();
  await expect(page.getByRole("heading", { name: "You could try" })).toBeVisible();
  await expect(page.getByRole("link", { name: /badminton/i }).first()).toBeVisible();
  await expect(page.getByText("Suggested by AI")).toHaveCount(0);
  await expectSound(page);
  await look(page, "ask");
});

test("someone in danger gets a number to call, and no suggestions", async ({ page }) => {
  await open(page, "/ask", "What do you feel like doing?");
  await page.getByLabel("What you’re after").fill("I don’t want to be here anymore");
  await page.getByRole("button", { name: "Suggest something" }).click();
  await expect(page.getByText(/Tele-MANAS on 14416/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "You could try" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.getByRole("heading", { name: "Not sure how to start?" })).toBeVisible();
});

test("one plain word finds something, and the page goes to the answer", async ({ page }) => {
  await open(page, "/ask", "What do you feel like doing?");
  await page.getByLabel("What you’re after").fill("games");
  await page.getByRole("button", { name: "Suggest something" }).click();
  const heading = page.getByRole("heading", { name: "You could try" });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.getByRole("link", { name: "Board games with the kids" })).toBeInViewport();
  await expectSound(page);
  await look(page, "ask-games");
});

test("the assistant plans a day around what’s already booked", async ({ page }) => {
  await page.goto("/plans/lake-walk-1");
  await page.getByRole("button", { name: "Join walk" }).click();
  await register(page);
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await page.getByRole("link", { name: "Plan a day with me" }).click();
  await expect(page.getByRole("heading", { name: "Plan a day around what you already have" })).toBeFocused();
  await page.getByLabel("Which day").selectOption("2027-01-10");
  await page.getByRole("button", { name: "Plan this day" }).click();
  await expect(page.getByRole("heading", { name: /^Sunday/ })).toBeFocused();
  await expect(page.getByText("Already planned.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Lake loop before the traffic" }).first()).toBeVisible();
  await expect(page.getByText("Suggested by AI")).toHaveCount(0);
  await expectSound(page);
  await look(page, "help-day");
  await page.getByRole("button", { name: /^Add to my week/ }).first().click();
  await expect(page.getByText(/^It’s on your week for/)).toBeVisible();
  await expect(page.getByText("You chose the day, and this is a good time for it").first()).toBeVisible();
});

test("the assistant helps someone go back, get in touch and adapt", async ({ page }) => {
  await page.goto("/plans/lake-walk-1");
  await page.getByRole("button", { name: "Join walk" }).click();
  await register(page);
  await demo(page, /^Skip to/);
  await page.getByRole("checkbox", { name: "Tara" }).check();
  await page.getByRole("button", { name: /private/i }).click();

  await page.getByRole("link", { name: "Asha, my journey" }).click();
  await page.getByRole("link", { name: "What’s worth doing again?" }).click();
  await page.getByRole("button", { name: "Suggest what to repeat" }).click();
  await expect(page).toHaveTitle(/familr/);
  await expect(page.getByRole("heading", { level: 4, name: "Lake loop before the traffic" })).toBeVisible();
  await expectSound(page);
  await look(page, "help-again");

  await page.getByRole("link", { name: "Circles", exact: true }).click();
  await page.getByRole("link", { name: "Who could I catch up with?" }).click();
  await page.getByRole("button", { name: "Suggest who to message" }).click();
  await expect(page).toHaveTitle(/familr/);
  await expect(page.getByRole("heading", { level: 4, name: "Tara" })).toBeVisible();
  await expectSound(page);
  await look(page, "help-people");
  await page.getByRole("link", { name: "Open the message: Tara" }).click();
  await expect(page.getByLabel("Your message")).toHaveValue(/^Hi Tara\. /);
  await expect(page.getByText("No messages yet.")).toBeVisible();

  await page.goto("/ask");
  await page.getByLabel("What you’re after").fill("My routine has changed, I’m moving to Whitefield");
  await page.getByRole("button", { name: "Suggest something" }).click();
  await expect(page.getByLabel("What’s different now?")).toHaveValue(/Whitefield/);
  await page.getByRole("button", { name: "Adapt my routine" }).click();
  await expect(page.getByText("Area: Whitefield")).toBeVisible();
  await expect(page.getByRole("heading", { level: 4, name: "The shaded avenue walk" })).toBeVisible();
  await page.getByRole("button", { name: "Use this from now on" }).click();
  await expect(page.getByText("Your choices are updated.")).toBeVisible();
  await expectSound(page);
  await look(page, "help-change");
});

test("the assistant shows what people want, and starts the plan", async ({ page }) => {
  await page.goto("/create");
  await page.getByRole("link", { name: "Help me choose what to start" }).click();
  await page.getByRole("button", { name: "Show me what’s wanted" }).click();
  await expect(page.getByText(/^4 people asked for it\. Nobody has planned one\./)).toBeVisible();
  await expectSound(page);
  await look(page, "help-start");
  await page.getByRole("link", { name: /^Start this plan: Familiar food in Indiranagar/ }).click();
  await expect(page.getByLabel("Activity")).toHaveValue("food");
  await expect(page.getByLabel("Area")).toHaveValue("indiranagar");
  await page.goto("/ask");
  await expect(page.getByRole("button", { name: "Plan a day for me" })).toBeVisible();
  await expectSound(page);
  await look(page, "ask-start");
});

test("a spending limit in plain words is kept", async ({ page }) => {
  await open(page, "/ask", "What do you feel like doing?");
  await page.getByLabel("What you’re after").fill("Find something peaceful under ₹300");
  await page.getByRole("button", { name: "Suggest something" }).click();
  await expect(page.getByText("Everything here that lists a price is ₹300 or less.")).toBeVisible();
  await expectSound(page);
});
