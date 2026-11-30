import { expect, test } from "@playwright/test";

test.describe("Responsive layout smoke & overflow guardrails", () => {
  test("guest landing route renders without horizontal overflow", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(600);

    const overflowPx = await page.evaluate(() => {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    expect(overflowPx).toBeLessThanOrEqual(2);
  });

  test("admin route renders cleanly without horizontal overflow across viewports", async ({
    page,
  }) => {
    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);

    const overflowPx = await page.evaluate(() => {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    expect(overflowPx).toBeLessThanOrEqual(2);
  });
});
