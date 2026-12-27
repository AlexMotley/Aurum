import { test, expect, type APIRequestContext, type Page } from "@playwright/test";

const TITLES = ["Alpha", "Bravo", "Charlie"];

async function widgetTitles(request: APIRequestContext): Promise<string[]> {
  const widgets: Array<{ title: string }> = await (await request.get("/api/dashboard/widgets")).json();
  return widgets.map((widget) => widget.title);
}

const cardTitles = (page: Page) => page.getByRole("heading", { level: 3 }).filter({ hasText: /^(Alpha|Bravo|Charlie)$/ });
const handles = (page: Page) => page.getByRole("button", { name: /^Move “/ });
const handle = (page: Page, title: string) => page.getByRole("button", { name: `Move “${title}”` });

async function centre(page: Page, title: string) {
  const box = await handle(page, title).boundingBox();
  if (!box) throw new Error(`no handle for ${title}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function openEditor(page: Page) {
  await page.goto("/");
  await expect(cardTitles(page)).toHaveText(TITLES);
  await page.getByRole("button", { name: "Reorder", exact: true }).click();
  await expect(handles(page)).toHaveCount(3);
  await handle(page, "Charlie").scrollIntoViewIfNeeded();
}

test.beforeEach(async ({ request }) => {
  const existing: Array<{ id: number }> = await (await request.get("/api/dashboard/widgets")).json();
  for (const { id } of existing) await request.delete(`/api/dashboard/widgets/${id}`);
  for (const title of TITLES) {
    const response = await request.post("/api/dashboard/widgets", {
      data: { type: "pie", title, dimension: "category", series: [{ metric: "sum", transaction_type: "expense" }] },
    });
    expect(response.ok()).toBe(true);
  }
});

test("dragging with the mouse saves one new order on Done", async ({ page, request }) => {
  const saves: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "PUT") saves.push(sent.url());
  });
  await openEditor(page);

  const from = await centre(page, "Charlie");
  const to = await centre(page, "Alpha");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
  await expect(handles(page).first()).toHaveAccessibleName("Move “Charlie”");
  expect(saves).toHaveLength(0);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(cardTitles(page)).toHaveText(["Charlie", "Alpha", "Bravo"]);
  expect(saves).toHaveLength(1);
  expect(await widgetTitles(request)).toEqual(["Charlie", "Alpha", "Bravo"]);

  await page.reload();
  await expect(cardTitles(page)).toHaveText(["Charlie", "Alpha", "Bravo"]);
});

test("Cancel leaves the order alone", async ({ page, request }) => {
  await openEditor(page);
  await handle(page, "Alpha").focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Picked up “Alpha”")).toBeAttached();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("“Alpha” is at position 2 of 3.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(handles(page).first()).toHaveAccessibleName("Move “Bravo”");

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(cardTitles(page)).toHaveText(TITLES);
  expect(await widgetTitles(request)).toEqual(TITLES);
});

test("a list that went stale in another tab is refused, then saves on retry", async ({ page, request }) => {
  await openEditor(page);
  await handle(page, "Alpha").focus();
  await page.keyboard.press("Space");
  await expect(page.getByText("Picked up “Alpha”")).toBeAttached();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText("“Alpha” is at position 2 of 3.")).toBeAttached();
  await page.keyboard.press("Space");
  await expect(handles(page).first()).toHaveAccessibleName("Move “Bravo”");

  const widgets: Array<{ id: number; title: string }> = await (await request.get("/api/dashboard/widgets")).json();
  await request.delete(`/api/dashboard/widgets/${widgets.find((widget) => widget.title === "Charlie")?.id}`);

  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByText("Couldn't save the order")).toBeVisible();
  await expect(handles(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(cardTitles(page)).toHaveText(["Bravo", "Alpha"]);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true });

  test("dragging with a finger moves the widget, not the page", async ({ page }) => {
    await openEditor(page);
    const from = await centre(page, "Charlie");
    const to = await centre(page, "Alpha");
    const scrollBefore = await page.evaluate(() => window.scrollY);

    // Real touch input through CDP: page.mouse would bypass touch-action,
    // which is exactly what decides between dragging and scrolling here.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
    for (let step = 1; step <= 10; step++) {
      const y = from.y + ((to.y - from.y) * step) / 10;
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from.x, y }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });

    await expect(handles(page).first()).toHaveAccessibleName("Move “Charlie”");
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (process.env.REORDER_SCREENSHOT) await page.screenshot({ path: process.env.REORDER_SCREENSHOT });

    await page.getByRole("button", { name: "Done" }).click();
    await expect(cardTitles(page)).toHaveText(["Charlie", "Alpha", "Bravo"]);
  });
});
