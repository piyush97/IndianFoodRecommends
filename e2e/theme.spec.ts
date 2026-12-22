import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const scheme = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
const canvas = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

const DARK_PAGES = [
  "/",
  "/delhi",
  "/delhi/place/chache-di-hatti",
  "/creator/e2e-creator",
  "/search?q=chole",
  "/submit",
  "/list?p=chache-di-hatti,kamla-nagar-dhaba",
];

test.describe("system dark", () => {
  test.use({ colorScheme: "dark" });

  for (const path of DARK_PAGES) {
    test(`no serious axe violations in dark on ${path}`, async ({ page }) => {
      await page.goto(path);
      expect(await canvas(page)).toBe("rgb(21, 23, 26)");
      const { violations } = await new AxeBuilder({ page })
        .exclude(".maplibregl-marker")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = violations
        .filter((v) => v.impact === "serious" || v.impact === "critical")
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
      expect(serious).toEqual([]);
    });
  }
});

test("the toggle pins the opposite scheme, keeps it on reload, and can go back", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/delhi");
  expect(await scheme(page)).toBe("light dark");
  expect(await canvas(page)).toBe("rgb(255, 255, 255)");

  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  expect(await canvas(page)).toBe("rgb(21, 23, 26)");
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();

  // The inline head script applies the stored value before first paint.
  await page.route("**/_next/static/**/*.js", (route) => route.abort());
  await page.reload();
  expect(await scheme(page)).toBe("dark");
  expect(await canvas(page)).toBe("rgb(21, 23, 26)");
  await page.unroute("**/_next/static/**/*.js");

  await page.reload();
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  expect(await scheme(page)).toBe("light dark");
  expect(await page.evaluate(() => localStorage.getItem("ifr:color-scheme"))).toBeNull();
});

test("without a stored choice the page follows the system scheme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  expect(await canvas(page)).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await canvas(page)).toBe("rgb(21, 23, 26)");
  await expect(page.getByRole("button", { name: "Switch to light theme" })).toBeVisible();
});
