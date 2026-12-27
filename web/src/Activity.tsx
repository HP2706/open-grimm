import { CursorToolOutput } from "@grimm/tool-output";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowLeft,
  ChevronDown,
  Activity as Pulse,
  FileCode2,
  CheckCheck,
  ClipboardCheck,
  X,
  Search,
  MessagesSquare,
  PanelRightClose,
  Check,
} from "lucide-react";
import { Sprite } from "./Sprite";
import {
  activity,
  clock,
  includes,
  number,
  post,
  type Entry,
  type Run,
} from "./model";

function Text({ text }: { text: string }) {
  const parts = text.split("`");
  return <>{parts.map((p, i) => (i % 2 ? <code key={i}>{p}</code> : p))}</>;
}
type Props = {
  run: Run;
  log: Entry[];
  selected: string;
  peer: string;
  choose: (id: string) => void;
  hide: () => void;
  canSend: boolean;
  showReport: () => void;
};
export function Activity({
  run,
  log,
  selected,
  peer,
  choose,
  hide,
  canSend,
  showReport,
}: Props) {
  const [filter, set] = useState("All");
  const [search, open] = useState(false);
  const [query, change] = useState("");
  const [limit, more] = useState(40);
  const [note, write] = useState("");
  const [err, error] = useState("");
  const [pending, busy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
    more(40);
  }, [filter, query]);
  const profile = run.agents.find((a) => a.id === selected);
  const index = (id: string) => run.agents.findIndex((a) => a.id === id);
  const usage = log.findLast(
    (e) => e.agent === selected && e.kind === "usage",
  )?.usage;
  const state = activity(log, selected);
  const feed = log
    .filter((e) => !selected || includes(e, selected))
    .filter((e) => !peer || includes(e, peer));
  const messages = feed.filter((e) => e.kind === "message");
  const shown = feed
    .filter(
      (e) =>
        (peer || filter === "Messages"
          ? e.kind === "message"
          : filter === "Commands"
            ? e.kind === "command"
            : [
                "command",
                "message",
                "response",
                "failed",
                "error",
                "end",
                "waiting",
                "environment",
                "tool",
              ].includes(e.kind)) &&
        [e.agent, e.to, e.text, e.kind]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .reverse();
  const result = (e: Entry) =>
    log.find(
      (r) =>
        r.kind === "result" &&
        r.agent === e.agent &&
        r.seq > e.seq &&
        r.call === e.call,
    );
  const checks = log.filter((e) => e.kind === "check");
  const icon = (e: Entry) =>
    e.kind === "end" ? (
      <ClipboardCheck size={18} />
    ) : e.agent ? (
      <Sprite size={28} index={index(e.agent)} />
    ) : (
      <Pulse size={17} />
    );
  return (
    <aside>
      <div className="activity-top">
        {selected ? (
          <button title="Back to activity" onClick={() => choose("")}>
            <ArrowLeft />
          </button>
        ) : (
          <Pulse />
        )}
        <h2>
          {peer
            ? selected + " ↔ " + peer
            : profile
              ? "Agent details"
              : "Activity"}
        </h2>
        <button
          title="Search activity"
          onClick={() => {
            open(!search);
            change("");
          }}
        >
          <Search />
        </button>
        <button title="Close panel" onClick={hide}>
          {selected ? <X /> : <PanelRightClose />}
        </button>
      </div>
      {search && (
        <div className="search">
          <input
            autoFocus
            value={query}
            onChange={(e) => change(e.target.value)}
            placeholder="Search events, agents, commands…"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                open(false);
                change("");
              }
            }}
          />
        </div>
      )}
      {profile && !peer && (
        <section className="details">
          <div className="identity">
            <Sprite index={index(selected)} />
            <div>
              <h2>{selected}</h2>
              <span>{profile.role}</span>
            </div>
            <b className="pill">{state}</b>
          </div>
          <div className="assignment">{profile.task}</div>
          <div className="facts">
            {messages.length} messages <span>·</span>{" "}
            {usage ? number(usage.totalTokens) : "0"} tokens <span>·</span>{" "}
            {feed.filter((e) => e.kind === "command").length} commands
          </div>
        </section>
      )}
      {!peer && (
        <div className="tabs">
          {["All", "Messages", "Commands"].map((t) => (
            <button key={t} aria-pressed={t === filter} onClick={() => set(t)}>
              {t}
              {t === "Messages" && <span>{messages.length}</span>}
            </button>
          ))}
        </div>
      )}
      <div className="entries" ref={panel}>
        {!shown.length && (
          <div className="empty">
            <MessagesSquare />
            {query
              ? "No matches"
              : peer
                ? "No messages exchanged yet"
                : "No events here yet"}
          </div>
        )}
        {shown.slice(0, limit).map((e) => {
          const isCommand = e.kind === "command",
            isMessage = e.kind === "message",
            end = e.kind === "end",
            r = isCommand ? result(e) : null;
          return (
            <article key={e.seq} className={e.kind}>
              <button
                className="mini"
                onClick={() =>
                  e.agent && index(e.agent) >= 0
                    ? choose(e.agent)
                    : showReport()
                }
              >
                {icon(e)}
              </button>
              <div className="event">
                <div className="byline">
                  {e.agent ? (
                    <button
                      onClick={() => {
                        if (index(e.agent!) >= 0) choose(e.agent!);
                      }}
                    >
                      {e.agent}
                    </button>
                  ) : (
                    <strong>
                      {end
                        ? "Run " + e.status
                        : e.kind === "environment"
                          ? "Sandbox ready"
                          : "System"}
                    </strong>
                  )}
                  {isMessage && (
                    <>
                      <ArrowRight size={13} />
                      <button
                        onClick={() =>
                          e.to && choose(e.to === "all" ? "" : e.to)
                        }
                      >
                        {e.to}
                      </button>
                    </>
                  )}
                  <time>{clock(e.ms)}</time>
                </div>
                {end ? (
                  <button className="success" onClick={showReport}>
                    {checks.length
                      ? checks.filter((c) => c.passed).length +
                        " of " +
                        checks.length +
                        " checks passed"
                      : "View summary"}{" "}
                    <ArrowRight size={14} />
                  </button>
                ) : isCommand ? (
                  <CursorToolOutput
                    command={e.text}
                    theme="light"
                    action={r ? (r.code === 0 ? "Ran" : "Failed") : "Running"}
                    summary={
                      e.text
                        .split("\n")
                        .find(
                          (l) => !l.startsWith("cd ") || l.includes("&&"),
                        ) || e.text
                    }
                    output={(r
                      ? (r.text || "No output") + "\nExit " + r.code
                      : "Running…"
                    )
                      .split("\n")
                      .map((text) => ({ tokens: [{ text }] }))}
                  />
                ) : e.kind === "tool" ? (
                  <p className="subtle">
                    <CheckCheck size={15} />
                    {e.text === "inbox" ? "Read inbox" : e.text} · {e.count}{" "}
                    {e.count === 1 ? "item" : "items"}
                  </p>
                ) : e.kind === "waiting" ? (
                  <p className="subtle">Waiting for {e.text}</p>
                ) : e.kind === "environment" ? (
                  <p>
                    {run.provider} · {e.text}
                  </p>
                ) : (
                  <details className="copy">
                    <summary>
                      <Text text={e.text} />
                    </summary>
                  </details>
                )}
              </div>
            </article>
          );
        })}
        {shown.length > limit && (
          <button className="secondary" onClick={() => more(limit + 50)}>
            Show earlier events
          </button>
        )}
      </div>
      {selected &&
        !peer &&
        canSend &&
        !["Done", "Failed", "Queued", "Ready"].includes(state) && (
          <form
            className="composer"
            onSubmit={async (e) => {
              e.preventDefault();
              busy(true);
              error("");
              try {
                await post("/" + run.id + "/message", {
                  agent: selected,
                  text: note,
                });
                write("");
              } catch (e) {
                error(String(e));
              } finally {
                busy(false);
              }
            }}
          >
            <input
              aria-label="Message agent"
              value={note}
              onChange={(e) => write(e.target.value)}
              placeholder={"Message " + selected + "…"}
              maxLength={3000}
            />
            <button className="primary" disabled={pending || !note.trim()}>
              <ArrowUp />
            </button>
            {err && <small>{err}</small>}
          </form>
        )}
    </aside>
  );
}

export function Report({ run, log }: { run: Run; log: Entry[] }) {
  const checks = log.filter((e) => e.kind === "check"),
    files = log.filter((e) => e.kind === "file");
  const usage = run.agents.map(
    (a) => log.findLast((e) => e.agent === a.id && e.kind === "usage")?.usage,
  );
  const sums = (k: "inputTokens" | "outputTokens" | "cachedInputTokens") =>
    usage.reduce((a, b) => a + (b?.[k] || 0), 0).toLocaleString();
  return (
    <>
      <h2>{run.title}</h2>
      <p className="explain">{run.task.split("\n")[0]}</p>
      <div className="stats">
        <div>
          <small>Input tokens</small>
          <strong>{sums("inputTokens")}</strong>
        </div>
        <div>
          <small>Cached input</small>
          <strong>{sums("cachedInputTokens")}</strong>
        </div>
        <div>
          <small>Output tokens</small>
          <strong>{sums("outputTokens")}</strong>
        </div>
      </div>
      <details>
        <summary>Full assignment</summary>
        <pre>{run.task}</pre>
      </details>
      {checks.length > 0 && <h3>Verification</h3>}
      {checks.map((c, i) => (
        <details key={c.seq}>
          <summary>
            {c.passed ? <Check color="#23966b" /> : <X color="#b34230" />}
            {i ? "Held-out input " + i : "Published example"}
            <ChevronDown />
          </summary>
          <pre>
            {JSON.stringify(
              {
                input: c.input,
                expected: c.expected,
                actual: c.output,
                stderr: c.stderr,
              },
              null,
              2,
            )}
          </pre>
        </details>
      ))}
      {files.length > 0 && <h3>Files from the sandbox</h3>}
      {files.map((f) => (
        <details key={f.seq}>
          <summary>
            <FileCode2 />
            {f.text}
            <ChevronDown />
          </summary>
          <pre>{f.source}</pre>
          <a
            download={f.text}
            href={
              "data:text/plain;charset=utf-8," +
              encodeURIComponent(f.source || "")
            }
          >
            Save file
          </a>
        </details>
      ))}
      <p className="explain">
        {run.model} · {run.provider} · {run.id}
      </p>
    </>
  );
}
