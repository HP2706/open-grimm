import { chromium, expect } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { setTimeout as hold } from "node:timers/promises";

const folder = resolve("test-results/video");
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
});
const size = { width: 1440, height: 820 };
const context = await browser.newContext({
  viewport: size,
  recordVideo: { dir: folder, size },
});
const page = await context.newPage();
const video = page.video();
const start = Date.now(),
  stamps = [];
const caption = (part, line) =>
  stamps.push({ time: (Date.now() - start) / 1000, part, line });
await page.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const pointer = document.createElement("div");
    pointer.setAttribute(
      "style",
      "position:fixed;pointer-events:none;z-index:50000;left:-50px;top:-50px;width:22px;height:22px;box-shadow:0 0 0 1px #8850db9c,0 1px 5px #6632be3f;border:6px solid #956eea39;background:#7944d9;background-clip:content-box;border-radius:50%;transition:transform .12s;",
    );
    const move = (e) => {
      pointer.style.left = e.clientX - 11 + "px";
      pointer.style.top = e.clientY - 11 + "px";
    };
    addEventListener("mousemove", move);
    addEventListener(
      "mousedown",
      () => (pointer.style.transform = "scale(1.7)"),
    );
    addEventListener("mouseup", () => (pointer.style.transform = ""));
    document.body.append(pointer);
  });
});
page.setDefaultTimeout(4500);
const $ = (s) => page.locator(s);
async function click(locator, delay = 650) {
  const element = typeof locator === "string" ? $(locator) : locator;
  await element.waitFor({ state: "visible" });
  await element.scrollIntoViewIfNeeded();
  const b = await element.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 23 });
  await hold(135);
  await element.click({ delay: 100 });
  await hold(delay);
}
async function load(title) {
  await click(".current", 520);
  await click($(".menu button").filter({ hasText: title }));
  await expect($("article.end")).toBeVisible();
  await expect($(".current")).toContainText(title);
}
async function detail(idx) {
  await click($(".actions button").first());
  await click($("dialog details").nth(idx), 2200);
  await page.keyboard.press("Escape");
  await hold(400);
}
try {
  await page.goto(
    (process.env.GRIMM_BASE_URL || "http://127.0.0.1:3030") +
      "/#og-4fe326032dad",
  );
  await expect($("article.end")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  caption(
    "OPEN GRIMM",
    "Five recorded coding runs. Each team used ten concurrent GPT 6.2 Sol agents.",
  );
  await hold(2700);
  await click("header .primary");
  await $("dialog select").selectOption("deploy");
  caption(
    "SETUP",
    "Choose a task and team size. Agents share a Harbor sandbox and communicate through HP Stack.",
  );
  await hold(2800);
  await page.keyboard.press("Escape");
  await hold(420);
  await $(".track input").fill("10500");
  caption(
    "01   DEPLOY LATENCY",
    "Watch engineers and testers exchange findings. The numbers count messages between agents.",
  );
  await click(".play", 8500);
  await click(".play", 400);
  caption(
    "INSPECT",
    "Select Lyra to see the assignment, then zoom in and read the conversation.",
  );
  await click('[aria-label="Inspect Lyra"]', 1300);
  await click('[title="Center agent"]', 850);
  await click($(".tabs button").nth(1), 1300);
  await click($("article.message summary").first(), 1900);
  await click('[title="Fit graph"]');
  await click('[title="Back to activity"]');
  await $(".track input").press("End");
  await hold(650);
  caption(
    "VERIFY",
    "Open the run details to compare output with the expected result for each held-out input.",
  );
  await detail(2);
  await load("CI shard balancing");
  caption(
    "02   CI SHARD BALANCING",
    "The team split tests by runtime. Inspect its generated code and the exact commands it ran.",
  );
  await click($(".tabs button").nth(2), 850);
  await click(
    $("article.command summary, .cursor-tool-output-disclosure").first(),
    2350,
  );
  await load("Custody reconciliation");
  caption(
    "03   CUSTODY RECONCILIATION",
    "Compare the roles that handled CSV parsing, position matching and reporting.",
  );
  await click($(".modes button").last(), 1900);
  await click($(".roster button").nth(1), 1600);
  await click($(".modes button").first());
  await click('[title="Back to activity"]');
  await load("Ticker disambiguation");
  caption(
    "04   TICKER DISAMBIGUATION",
    "Click a connection to isolate the conversation between two agents.",
  );
  await click($(".edgecount").nth(1), 2300);
  await click('[title="Back to activity"]');
  await load("Quick fix routing");
  caption(
    "05   QUICK FIX ROUTING",
    "Review the code that grouped fixes by time window and selected the most experienced reviewer.",
  );
  await detail(5);
  caption(
    "RESULTS",
    "All 20 output checks passed. Export the event log to keep the full run and its code.",
  );
  await click("header a[download]", 2200);
  await hold(900);
} finally {
  await context.close();
  await browser.close();
}
const raw = await video.path();
const seconds = Number(
  execFileSync(
    "ffprobe",
    ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", raw],
    { encoding: "utf8" },
  ).trim(),
);
const offset = seconds - (Date.now() - start) / 1000;
function fmt(t) {
  return (
    "0:" +
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    (t % 60).toFixed(2).padStart(5, "0")
  );
}
let ass =
  "[Script Info]\nScriptType: v4.00+\nPlayResX: 1440\nPlayResY: 900\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Label,DejaVu Sans,17,&H00FFBFAE,&H0,&H0,&H0,-1,0,0,0,100,100,0,0,1,0,0,4,34,10,0,1\nStyle: Body,DejaVu Sans,23,&H00FFFFFF,&H0,&H0,&H0,0,0,0,0,100,100,0,0,1,0,0,4,346,26,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
for (const [i, s] of stamps.entries()) {
  const time =
    fmt(i === 0 ? 0 : s.time + offset) +
    "," +
    fmt(i === stamps.length - 1 ? seconds : stamps[i + 1].time + offset);
  for (const [style, x, label] of [
    ["Label", 32, s.part],
    ["Body", 350, s.line],
  ])
    ass +=
      "Dialogue: 0," +
      time +
      "," +
      style +
      ",,0,0,0,,{\\pos(" +
      x +
      ",860)\\fad(120,90)}" +
      label +
      "\n";
}
writeFileSync(folder + "/captions.ass", ass);
execFileSync(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-i",
    raw,
    "-vf",
    "pad=1440:900:0:0:color=0x221f2e,ass=captions.ass",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "16",
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    resolve(process.argv[2] || "test-results/walkthrough.mp4"),
  ],
  { cwd: folder },
);
console.log(stamps, seconds);
