export type Agent = {
  id: string;
  parent: string | null;
  role: string;
  task: string;
};
export type Run = {
  id: string;
  title: string;
  model: string;
  case: string | null;
  task: string;
  duration: number;
  status: string;
  provider: string;
  agents: Agent[];
  created: string;
};
export type Entry = {
  seq: number;
  kind: string;
  ms: number;
  agent: string | null;
  to?: string;
  text: string;
  usage?: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens: number;
    totalTokens: number;
  };
  code?: number;
  call?: number;
  passed?: boolean;
  status?: string;
  expected?: unknown;
  input?: unknown;
  output?: string;
  source?: string;
  stderr?: string;
  count?: number;
};
export type Library = {
  runs: Run[];
  live: boolean;
  provider: string;
  cases: { key: string; title: string; goal: string }[];
};
export const clock = (ms: number) =>
  [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export const number = (n: number) =>
  new Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export const includes = (event: Entry, id: string) =>
  event.agent === id || event.to === id || event.to === "all";
export const activity = (log: Entry[], name: string) => {
  const e = log.findLast(
    (e) =>
      e.agent === name && !["usage", "message", "response"].includes(e.kind),
  );
  return (
    (
      {
        done: "Done",
        failed: "Failed",
        waiting: "Waiting",
        started: "Working",
        ready: "Ready",
        command: "Running",
        result: "Working",
        tool: "Working",
        error: "Error",
      } as Record<string, string>
    )[e?.kind || ""] || "Queued"
  );
};
export async function post(url: string, body: unknown = {}) {
  const response = await fetch("/api/runs" + url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Grimm": "1" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Check the task and team size.",
    );
  return data;
}
declare global {
  interface Window {
    GRIMM_ARCHIVE?: { library: Library; logs: Record<string, string> };
  }
}
export async function readLog(id: string) {
  const text: string = window.GRIMM_ARCHIVE
    ? window.GRIMM_ARCHIVE.logs[id]
    : await (await fetch("/api/runs/" + id + "/log")).text();
  return text
    .trim()
    .split("\n")
    .map((l) => JSON.parse(l) as Entry);
}
export function exportLink(id: string) {
  const archive = window.GRIMM_ARCHIVE;
  return archive
    ? "data:application/x-ndjson;charset=utf-8," +
        encodeURIComponent(archive.logs[id])
    : "/api/runs/" + id + "/log";
}
