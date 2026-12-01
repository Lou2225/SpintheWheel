import { expect, test } from "@playwright/test";

const FULL_GCASH_REGEX = /\b09\d{9}\b|\b09\d{2}\s\d{3}\s\d{4}\b/;

test.describe("Guest invite gate, validation, privacy & Winners Board E2E", () => {
  test("invite gate validates empty codes, parses pasted URLs, and blocks unknown codes", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(500);

    // Dismiss the interactive GuestPreloader ("Tap to begin") if shown
    const tapToBeginBtn = page.getByRole("button", { name: /tap to begin/i });
    if (await tapToBeginBtn.isVisible({ timeout: 4_000 }).catch(() => false)) {
      await tapToBeginBtn.click();
    }

    // Submit empty code -> shows inline validation error
    const codeInput = page.locator("#guest-invite-code-input");
    await expect(codeInput).toBeVisible();
    await page.locator('button[type="submit"]').click();
    await expect(page.locator("#guest-invite-code-err")).toBeVisible({ timeout: 8_000 });

    // Paste a full invite URL -> extracts code and routes to /s/TEST-9999
    await codeInput.fill("http://localhost:3000/s/TEST-9999");
    await expect(codeInput).toHaveValue("TEST-9999");
    await page.locator('button[type="submit"]').click();

    await page.waitForURL(/\/s\/TEST-9999/i, { timeout: 25_000 });

    // Unknown invite shows friendly blocked screen & zero horizontal overflow
    await expect(page.locator("h1")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("#displayName")).toHaveCount(0);
    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowPx).toBeLessThanOrEqual(2);
  });

  test("public Winners Board never exposes unmasked GCash numbers and renders cleanly", async ({
    page,
  }) => {
    await page.goto("/wall", { waitUntil: "load" });
    await page.waitForTimeout(800);

    // Privacy check (GEMINI.md §4 #4): no full 11-digit GCash numbers in public DOM
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(FULL_GCASH_REGEX);

    // Zero horizontal overflow
    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowPx).toBeLessThanOrEqual(2);
  });

  test("unauthenticated /admin shows auth gate and never leaks private data", async ({ page }) => {
    await page.goto("/admin", { waitUntil: "load" });

    // Auth gate input (email in Supabase mode or passcode in local dev mode) should be present
    const authInput = page.locator("#admin-route-email, #admin-route-passcode");
    await expect(authInput.first()).toBeVisible({ timeout: 20_000 });

    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(FULL_GCASH_REGEX);
  });
});
