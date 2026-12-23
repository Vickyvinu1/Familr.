import { expect, test, type Page } from "@playwright/test";
import { expectSound, register } from "./helpers";

/** Stands in for Google’s script, with made-up places. It copies only the parts lib/maps/google.ts relies on. */
const GOOGLE = `
  const names = ["Demo Dosa Corner", "Demo Filter Coffee"];
  window.asked = [];
  class Search extends HTMLElement {
    connectedCallback() {
      const request = this.querySelector("gmp-place-nearby-search-request, gmp-place-text-search-request");
      window.asked.push({ types: request.includedTypes, words: request.textQuery, near: request.locationRestriction ?? request.locationBias });
      this.places = request.textQuery === "nothing" ? [] : names.map((name, n) => ({ id: "ChIJdemoplace" + n, location: { lat: 12.9, lng: 77.6 } }));
      this.places.forEach((place, n) => {
        const button = document.createElement("button");
        button.textContent = names[n];
        button.onclick = () => this.dispatchEvent(Object.assign(new Event("gmp-select"), { place }));
        this.append(button);
      });
      setTimeout(() => this.dispatchEvent(new Event("gmp-load")));
    }
  }
  class Card extends HTMLElement {
    connectedCallback() {
      const id = this.querySelector("gmp-place-details-place-request").getAttribute("place");
      const line = document.createElement("p");
      line.textContent = names[Number(id.at(-1))] + ", Google Maps";
      this.append(line);
      setTimeout(() => this.dispatchEvent(new Event("gmp-load")));
    }
  }
  class MapBox extends HTMLElement { innerMap = { fitBounds() {}, setOptions() {} }; }
  customElements.define("gmp-place-search", Search);
  customElements.define("gmp-place-details-compact", Card);
  customElements.define("gmp-map", MapBox);
  class LatLngBounds { extend() {} }
  class AdvancedMarkerElement extends EventTarget {}
  window.google = { maps: { importLibrary: async () => ({ LatLngBounds, AdvancedMarkerElement }) } };
  window.familrMap();
`;

/** Every request to Google, so a test can say that there were none. */
async function google(page: Page, works = true) {
  const requests: string[] = [];
  await page.route(/googleapis\.com|gstatic\.com|google\.com/, (route) => {
    requests.push(route.request().url());
    return works ? route.fulfill({ contentType: "text/javascript", body: GOOGLE }) : route.abort();
  });
  return requests;
}
const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: { types?: string[]; words?: string; near: { center: { lat: number } } }[] }).asked);

test("someone finds a place on the map, keeps it, plans it and goes", async ({ page }) => {
  const requests = await google(page);
  await page.goto("/explore");
  await page.getByRole("link", { name: "See what’s around on a map" }).click();
  await expect(page.getByRole("heading", { name: "What’s around you?" })).toBeVisible();
  await expectSound(page);
  expect(requests, "Google hears nothing until someone searches").toEqual([]);

  await page.getByRole("button", { name: "Food and drink" }).click();
  await expect(page.getByText("Food and drink: 2 places")).toBeVisible();
  await page.getByRole("button", { name: "Demo Dosa Corner" }).click();
  await expect(page.getByRole("heading", { name: "The place you chose" })).toBeFocused();
  await expect(page.getByText("Demo Dosa Corner, Google Maps")).toBeVisible();
  await expectSound(page);

  await page.getByRole("button", { name: "Want to go" }).click();
  await register(page);
  await expect(page.getByText("On your to-do list.", { exact: true })).toBeVisible();
  await page.getByText("Pick a day").click();
  await page.getByRole("button", { name: "Set the day" }).click();
  await expect(page.getByText(/^On your to-do list for/)).toBeVisible();
  await page.getByText("Add a note").click();
  await page.getByLabel("Your note").fill("Try the ghee roast");
  await page.getByRole("button", { name: "Keep note" }).click();

  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).toContain("ChIJdemoplace0");
  expect(stored, "nothing of Google’s is kept but the ID").not.toContain("Demo Dosa Corner");

  await page.getByRole("link", { name: "Your places (1)" }).click();
  await expect(page.getByRole("heading", { name: "Try the ghee roast" })).toBeVisible();
  await expect(page.getByText("Demo Dosa Corner, Google Maps")).toBeVisible();
  await expectSound(page);
  await page.getByRole("button", { name: /^I went today/ }).click();
  await expect(page.getByRole("heading", { name: "Been" })).toBeVisible();
  await page.goto("/home");
  await page.getByRole("link", { name: "See all your places" }).click();
  await page.getByRole("button", { name: /^Remove/ }).click();
  await expect(page.getByRole("heading", { name: "Try the ghee roast" })).toBeHidden();
});

test("words, area and location each change the search, and location is forgotten", async ({ page, context }) => {
  await google(page);
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 12.5, longitude: 77.5 });
  await page.goto("/nearby?area=whitefield");
  await page.getByLabel("Or in your own words").fill("Pottery class");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("“Pottery class”: 2 places around Whitefield.")).toBeVisible();
  await page.getByRole("button", { name: "Use my location instead" }).click();
  await expect(page.getByText("“Pottery class”: 2 places near you.")).toBeVisible();
  expect((await asked(page)).map(({ words, near }) => [words, near.center.lat])).toEqual([["Pottery class", 12.9698], ["Pottery class", 12.5]]);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))).not.toContain("12.5");
  await page.getByRole("button", { name: "Stop using my location" }).click();
  await expect(page.getByText("“Pottery class”: 2 places around Whitefield.")).toBeVisible();
  await page.getByLabel("Or in your own words").fill("nothing");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/^Nothing for “nothing”/)).toBeVisible();
});

test("a map that doesn’t answer says so and leaves a way on", async ({ page }) => {
  await google(page, false);
  await page.goto("/nearby");
  await page.getByRole("button", { name: "Outdoors" }).click();
  await expect(page.getByRole("heading", { name: "Google’s map isn’t answering" })).toBeVisible();
  await expectSound(page);
  await page.getByRole("link", { name: "Go to Explore" }).click();
  await expect(page).toHaveURL(/\/explore/);
});

test("anyone can read the terms and how data is used", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("link", { name: "Google Privacy Policy" })).toHaveAttribute("href", "https://policies.google.com/privacy");
  await expectSound(page);
  await page.getByRole("link", { name: "terms of use" }).click();
  await expect(page.getByRole("heading", { name: "Terms of use" })).toBeVisible();
  await expectSound(page);
});
