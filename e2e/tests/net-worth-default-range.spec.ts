import { test, expect } from "@playwright/test";

// Regression for v0.17.1: Net Worth defaulted to a 30-day window, which
// frequently shows a dip just from short-window noise even when the
// long-run trend is a climb — demotivating for no good reason. It
// opens on 6 months now, and must not slip back to 30 days. See UPDATES.md
// (v0.17.1) and frontend/src/pages/NetWorthPage.tsx.
test("Net Worth opens with the 6M range active, not 30D", async ({ page }) => {
  await page.goto("/net-worth");

  const sixMonthButton = page.getByRole("button", { name: "6M", exact: true });
  const thirtyDayButton = page.getByRole("button", { name: "30D", exact: true });
  await expect(sixMonthButton).toBeVisible();

  const sixMonthClass = await sixMonthButton.getAttribute("class");
  const thirtyDayClass = await thirtyDayButton.getAttribute("class");
  expect(sixMonthClass).toContain("bg-surface-2");
  expect(thirtyDayClass).not.toContain("bg-surface-2");
});
