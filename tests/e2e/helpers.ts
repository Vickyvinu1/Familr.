import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export async function register(page: Page, name = "Asha") {
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("First name").fill(name);
  await dialog.getByLabel("I’m 18 or older").check();
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toBeHidden();
}

export async function demo(page: Page, button: string | RegExp) {
  const bar = page.getByRole("complementary", { name: "Prototype controls" });
  if (!(await bar.locator("details").evaluate((node: HTMLDetailsElement) => node.open))) {
    await bar.locator("summary").click();
  }
  await bar.getByRole("button", { name: button }).click();
  await bar.locator("summary").click();
}

/** No sideways scrolling, and no WCAG A or AA problems axe can find. */
export async function expectSound(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `sideways scroll on ${page.url()}`).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}
