import { test, expect } from "@playwright/test";
test("inspect replays on desktop and narrow screens", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator(".node")).toHaveCount(10);
  await expect(page.locator("article.end")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/default.png" });
  await page.getByTitle("Switch run").click();
  const options = page.locator(".menu button");
  await expect(options).toHaveCount(5);
  await options.filter({ hasText: "Deploy latency" }).click();
  await expect(page.locator("article.end")).toBeVisible();
  await page.getByRole("button", { name: "Inspect Lyra" }).click();
  await expect(page.locator(".identity")).toContainText("Lyra");
  await page.locator(".tabs button").filter({ hasText: "Messages" }).click();
  await page.screenshot({ path: "test-results/agent.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Close panel").click();
  await page.screenshot({ path: "test-results/mobile.png" });
  expect(errors).toEqual([]);
});

test("scrub, inspect links, replay, zoom, filter and inspect saved files", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("article.end")).toBeVisible();
  await page.locator(".edgecount").first().click();
  await expect(page.locator("aside h2")).toContainText("↔");
  await expect(page.locator("article.message")).not.toHaveCount(0);
  await page.getByTitle("Back to activity").click();
  await page.getByTitle("Zoom in").click();
  await expect(page.locator(".percent")).toHaveText("123%");
  await page.getByTitle("Fit graph").click();
  await page.getByRole("button", { name: "Agents", exact: true }).click();
  await expect(page.locator(".roster button")).toHaveCount(10);
  await page.getByRole("button", { name: "Graph", exact: true }).click();
  await page.getByRole("button", { name: "Run details" }).click();
  await expect(page.getByText("Held-out input 3")).toBeVisible();
  await page.locator("dialog").getByText("solve.py", { exact: true }).click();
  await expect(page.locator("dialog details[open] pre")).toContainText(
    "import",
  );
  await page.keyboard.press("Escape");
  await page.locator(".track input").fill("12000");
  await page.getByTitle("Play replay").click();
  await expect(page.locator(".counter")).toContainText("00:13");
  await page.getByTitle("Pause", { exact: true }).click();
  await page.getByRole("button", { name: "New run" }).click();
  await page.locator("dialog select").selectOption("shards");
  await page.locator("dialog input[type=number]").fill("100");
  await expect(
    page.getByText("Starts 100 concurrent turns.", { exact: false }),
  ).toBeVisible();
});

test("large roster can be searched and focused without inference", async ({
  page,
}) => {
  const agents = Array.from({ length: 100 }, (_, i) => ({
    id: i ? "Agent-" + (i + 1) : "Atlas",
    parent: i === 0 ? null : i <= 3 ? "Atlas" : "Agent-" + (((i - 1) % 3) + 2),
    role: i ? "Contributor" : "Coordinator",
    task: "Layout test",
  }));
  const run = {
    id: "preview",
    title: "Roster layout",
    agents,
    model: "fixture",
    provider: "test",
    status: "completed",
    duration: 100,
    task: "Layout test",
  };
  await page.route("**/api/runs", (route) =>
    route.fulfill({
      json: { runs: [run], cases: [], live: false, provider: "test" },
    }),
  );
  await page.route("**/api/runs/preview/log", (route) =>
    route.fulfill({ body: JSON.stringify({ kind: "run", ms: 0, seq: 0 }) }),
  );
  await page.goto("/");
  await expect(page.locator(".node")).toHaveCount(100);
  await page.screenshot({ path: "test-results/large.png" });
  await page
    .getByRole("button", { name: "Inspect Agent-100", exact: true })
    .click();
  await expect(page.locator(".identity")).toContainText("Agent-100");
  await page.getByRole("button", { name: "Agents", exact: true }).click();
  await page.locator(".find input").fill("Agent-86");
  await expect(page.locator(".roster button")).toHaveCount(1);
  await page.locator(".roster button").click();
  await expect(page.locator(".identity")).toContainText("Agent-86");
});
