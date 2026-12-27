import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test("standalone archive needs no network and exports a selected log", async ({
  page,
}) => {
  test.skip(!process.env.GRIMM_ARCHIVE);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().startsWith("http")) errors.push(r.url());
  });
  await page.setContent(readFileSync(process.env.GRIMM_ARCHIVE!, "utf8"));
  await expect(page.locator(".node")).toHaveCount(10);
  await expect(page.locator("article.end")).toBeVisible();
  await expect(page.locator(".brand img")).toHaveJSProperty("complete", true);
  const download = page.waitForEvent("download");
  await page.getByTitle("Download log").click();
  expect((await download).suggestedFilename()).toMatch(/og-.*.jsonl/);
  await page.getByTitle("Switch run").click();
  await expect(page.locator(".menu button")).toHaveCount(5);
  expect(errors).toEqual([]);
});
