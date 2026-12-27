// Bundle archived runs into a standalone, read-only single file. Never include personal logs.
import {
  readFileSync as read,
  writeFileSync as write,
  readdirSync as ls,
} from "node:fs";
import { execFileSync } from "node:child_process";
if (process.env.GRIMM_UI_LIB) throw Error("Export only from the public build");
execFileSync("npm", ["run", "build"], { stdio: "inherit" });
const dir = "../examples";
const logs = Object.fromEntries(
  ls(dir)
    .filter((id) => /^og-[0-9a-f]{12}$/.test(id))
    .map((id) => [id, read(dir + "/" + id + "/events.jsonl", "utf8")]),
);
const runs = Object.values(logs)
  .map((text) => {
    const lines = text.trim().split("\n");
    const { status, ms } = JSON.parse(lines.at(-1));
    return { ...JSON.parse(lines[0]), status, duration: ms };
  })
  .sort((a, b) => b.created.localeCompare(a.created));
const library = {
  runs,
  live: false,
  provider: "docker",
  cases: runs.map((r) => ({
    key: r.case,
    title: r.title,
    goal: r.task.split("\n")[0],
  })),
};
const data = JSON.stringify({ library, logs }).replaceAll("<", "\\u003c");
const asset = (url, type) =>
  "data:" + type + ";base64," + read("dist/" + url).toString("base64");
const page = read("dist/index.html", "utf8")
  .replace("/mark.svg", asset("mark.svg", "image/svg+xml"))
  .replace(
    /<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/,
    (_, path) =>
      "<style>" +
      read("dist/" + path, "utf8").replace(
        /url\(([^)]+\.woff2)\)/g,
        (_, font) => "url(" + asset(font, "font/woff2") + ")",
      ) +
      "</style>",
  )
  .replace(
    /<script[^>]+src="([^"]+)"[^>]*><\/script>/,
    (_, path) =>
      "<script>window.GRIMM_ARCHIVE=" +
      data +
      '</script><script type="module">' +
      read("dist/" + path, "utf8")
        .replaceAll("/mark.svg", asset("mark.svg", "image/svg+xml"))
        .replace(/<\/script/gi, "<\\/script") +
      "</script>",
  );
const notices =
  read("../LICENSE", "utf8") + "\n" + read("../THIRD_PARTY.txt", "utf8");
write(
  process.argv[2] || "dist/open-grimm.html",
  page.replace(
    "</body>",
    () =>
      "<template id=licenses>" +
      notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
      "</template></body>",
  ),
);
