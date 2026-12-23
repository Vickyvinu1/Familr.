import { expect, test, type Page } from "@playwright/test";
import { demo, expectSound, register } from "./helpers";

/** An empty map in place of OpenFreeMap’s, and every request to it, so a test can say that there were none. */
async function background(page: Page, works = true) {
  const requests: string[] = [];
  await page.route(/openfreemap\.org/, (route) => {
    requests.push(route.request().url());
    return works ? route.fulfill({ json: { version: 8, sources: {}, layers: [{ id: "ground", type: "background", paint: { "background-color": "#f0ece3" } }] } }) : route.abort();
  });
  return requests;
}

test("someone finds a place on the map, keeps it, plans it and goes", async ({ page }) => {
  const requests = await background(page);
  await page.goto("/explore");
  await page.getByRole("link", { name: "See what’s around on a map" }).click();
  await expect(page.getByRole("heading", { name: "What’s around you?" })).toBeVisible();
  await expectSound(page);
  expect(requests, "nothing leaves until someone looks for something").toEqual([]);

  await page.getByLabel("Area").selectOption("jayanagar");
  await page.getByRole("button", { name: "Hobbies" }).click();
  await expect(page.getByText(/^Hobbies: \d+ places around Jayanagar/)).toBeVisible();
  await page.getByLabel("Show").selectOption("Bookshop");
  const row = page.locator(".near-row").first();
  const name = (await row.locator("span").first().textContent())!;
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("link", { name: "© OpenStreetMap contributors" }).last()).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  await expectSound(page);

  await page.getByRole("button", { name: "Want to go" }).click();
  await register(page);
  await expect(page.getByText("On your to-do list.", { exact: true })).toBeVisible();
  await page.getByText("Pick a day").click();
  await page.getByRole("button", { name: "Set the day" }).click();
  await expect(page.getByText(/^On your to-do list for/)).toBeVisible();
  await page.getByText("Add a note").click();
  await page.getByLabel("Your note").fill("Ask for the poetry shelf");
  await page.getByRole("button", { name: "Keep note" }).click();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toMatch(/osm-[nwr]\d+/);

  await page.getByRole("link", { name: "Your places (1)" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByText("Ask for the poetry shelf", { exact: true }).first()).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: /^I went today/ }).click();
  await expect(page.getByRole("heading", { name: "Been" })).toBeVisible();
  await page.goto("/home");
  await page.getByRole("link", { name: "See all your places" }).click();
  await page.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeHidden();
});

test("choosing on the map opens the place in the list", async ({ page }) => {
  await background(page);
  await page.goto("/nearby?area=hsr");
  await page.getByRole("button", { name: "Entertainment" }).click();
  await expect(page.locator(".map-pin").first()).toBeAttached();
  const outside = () => page.locator(".near-map").evaluate((map) => {
    const box = map.getBoundingClientRect();
    return [...map.querySelectorAll(".map-pin")].filter((pin) => { const at = pin.getBoundingClientRect(); return at.left < box.left || at.right > box.right || at.top < box.top || at.bottom > box.bottom; }).length;
  });
  await expect.poll(outside, "every listed place is in view").toBe(0);
  await page.locator(".map-pin").first().dispatchEvent("click");
  await expect(page.locator(".near-row").first()).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".map-pin-chosen")).toHaveCount(1);
});

test("words, area and location each change the search, and location is forgotten", async ({ page, context }) => {
  await background(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.9352, longitude: 77.6245 });
  await page.goto("/nearby?area=whitefield");
  await page.getByLabel("Or in your own words").fill("Bookshop");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/^“Bookshop”: .*Whitefield/)).toBeVisible();
  await page.getByRole("button", { name: "Use my location instead" }).click();
  await expect(page.getByText(/^“Bookshop”: .*(near|of) you/)).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("12.93");
  await page.getByRole("button", { name: "Stop using my location" }).click();
  await expect(page.getByText(/^“Bookshop”: .*Whitefield/)).toBeVisible();
  await page.getByLabel("Or in your own words").fill("submarine");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/^OpenStreetMap lists nothing for “submarine”/)).toBeVisible();
});

test("someone outside the covered part of the city is told so", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 25.2, longitude: 55.3 });
  await page.goto("/nearby");
  await page.getByRole("button", { name: "Use my location instead" }).click();
  await expect(page.getByText("You’re outside the part of Bengaluru this map covers. Choose an area instead.")).toBeVisible();
});

test("a suggestion opens the map with its search made", async ({ page }) => {
  await background(page);
  await page.goto("/nearby?area=hsr&q=arts+centre");
  await expect(page.getByText(/^“arts centre”: \d+ places .*HSR Layout/)).toBeVisible();
});

test("the list works when the map’s background doesn’t answer", async ({ page }) => {
  await background(page, false);
  await page.goto("/nearby");
  await page.getByRole("button", { name: "Outdoors" }).click();
  await expect(page.locator(".near-row").first()).toBeVisible();
  await expectSound(page);
});

test("a list that doesn’t load says so, and can be tried again", async ({ page }) => {
  await background(page);
  await page.route("**/osm/places.json", (route) => route.abort());
  await page.goto("/nearby");
  await page.getByRole("button", { name: "Outdoors" }).click();
  await expect(page.getByRole("heading", { name: "We couldn’t open the list of places" })).toBeVisible();
  await expectSound(page);
  await page.unroute("**/osm/places.json");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".near-row").first()).toBeVisible();
});

test("a circle’s recommendations come first for what someone looks for", async ({ page }) => {
  await background(page);
  await page.goto("/plans/lake-lap");
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await register(page);
  // Starting a circle has its own test, so this one begins inside one
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("familr:v1")!);
    saved.social.circles = [{ id: "demo", name: "Sunday people", planId: null, status: "joined", members: [{ id: "nila", name: "Nila", status: "joined" }], challengeOn: null }];
    localStorage.setItem("familr:v1", JSON.stringify(saved));
  });
  await page.goto("/nearby?area=jayanagar");
  await page.getByRole("button", { name: "Hobbies" }).click();
  await expect(page.getByText(/^Nobody in your circles has recommended anything here yet/)).toBeVisible();
  const row = page.locator(".near-row").first();
  const name = (await row.locator("span").first().textContent())!;
  await row.click();
  await page.getByText("Recommend to a circle", { exact: true }).click();
  await expect(page.getByLabel("Circle", { exact: true })).toHaveValue("demo");
  await page.getByLabel("Why you like it, if you want to say").fill("Ask for the poetry shelf");
  await expectSound(page);
  await page.getByRole("button", { name: "Recommend", exact: true }).click();
  const circles = page.locator(".near-circles");
  await expect(circles.getByRole("button", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) })).toBeVisible();
  await expect(circles.getByText("You in Sunday people: Ask for the poetry shelf")).toBeVisible();
  await expect(page.locator(".map-pin-circle")).toHaveCount(1);
  await expectSound(page);

  await page.getByRole("button", { name: "Food and drink" }).click();
  await expect(circles, "only what matches the search").toBeHidden();

  await demo(page, /^(Go|Move|Skip)/);
  await page.goto("/nearby?area=whitefield");
  await page.getByRole("button", { name: "Outdoors" }).click();
  await expect(circles.getByText("Nila in Sunday people: Demo note: my favourite slow walk.")).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: "Hobbies" }).click();
  await circles.locator(".near-row").click();
  await page.getByRole("button", { name: /^Take back/ }).click();
  await expect(circles).toBeHidden();
});

test("your places also gathers what’s kept on familr, without the map", async ({ page }) => {
  await page.goto("/plans/lake-lap");
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await register(page);
  await page.goto("/home");
  await page.getByRole("link", { name: "Your places", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved", exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await expectSound(page);
});

test("anyone can read the terms and how data is used", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("link", { name: "OpenFreeMap" })).toBeVisible();
  await expectSound(page);
  await page.getByRole("link", { name: "terms of use" }).click();
  await expect(page.getByRole("heading", { name: "Terms of use" })).toBeVisible();
  await expect(page.getByRole("link", { name: "download our copy" })).toHaveAttribute("href", "/osm/places.json");
  await expectSound(page);
});

test("someone asks a circle, invites them to a place, and opens it from the conversation", async ({ page }) => {
  await background(page);
  await page.goto("/plans/lake-lap");
  await page.getByRole("button", { name: /^Save/ }).first().click();
  await register(page);
  await page.goto("/nearby?area=jayanagar&kind=hobby");
  await expect(page.locator(".near-row").first()).toBeVisible();
  await expect(page.getByText("Ask someone what they’d recommend")).toBeHidden();
  await page.locator(".near-row").first().click();
  await page.getByText("Invite or tell someone", { exact: true }).click();
  await expect(page.getByRole("link", { name: "See how that starts" })).toBeVisible();
  // Starting a circle has its own test, so this one begins inside one
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("familr:v1")!);
    saved.social.circles = [{ id: "demo", name: "Sunday people", planId: null, status: "joined", members: [{ id: "nila", name: "Nila", status: "joined" }], challengeOn: null }];
    localStorage.setItem("familr:v1", JSON.stringify(saved));
  });
  await page.reload();
  await page.getByText("Ask someone what they’d recommend").click();
  await expectSound(page);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Sent to Sunday people.")).toBeVisible();

  const row = page.locator(".near-row").first();
  const name = (await row.locator("span").first().textContent())!;
  await row.click();
  await page.getByText("Invite or tell someone", { exact: true }).click();
  const form = page.locator(".near-list form").filter({ has: page.getByRole("button", { name: "Invite", exact: true }) });
  await form.getByLabel("Anything to add").fill("Coffee after?");
  await expectSound(page);
  await form.getByRole("button", { name: "Invite", exact: true }).click();
  await form.getByRole("link", { name: "See the conversation" }).click();

  await expect(page.getByText(/^What would you recommend for hobbies around Jayanagar\?$/)).toBeVisible();
  await expect(page.getByText(`Would you like to go to ${name} with me?`)).toBeVisible();
  await expectSound(page);
  await page.getByRole("link", { name: "See it on the map" }).last().click();
  await expect(page.getByText(`${name} is on the map.`)).toBeVisible();
  await expect(page.locator(".near-row")).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".map-pin")).toHaveCount(1);
  await expectSound(page);
  await page.goto("/nearby?place=osm-n99999999999999");
  await expect(page.getByText(/no longer lists that place/)).toBeVisible();
});
