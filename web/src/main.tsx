import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelRightOpen,
  ChevronDown,
  Check,
  Plus,
  List,
  Users,
  MessagesSquare,
  X,
  Download,
  ClipboardList,
  Hexagon,
  Share2,
  History,
  CircleCheck,
  Square,
  ArrowUpRight,
} from "lucide-react";
import {
  activity,
  clock,
  post,
  readLog,
  exportLink,
  type Run,
  type Library,
  type Entry,
} from "./model";
import { Graph } from "./Graph";
import { Sprite } from "./Sprite";
import { Timeline } from "./Timeline";
import { Activity, Report } from "./Activity";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./styles.css";

function Modal({
  children,
  close,
}: {
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal">
        <button className="close" title="Close" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function NewRun({ lib, onRun }: { lib: Library; onRun: (id: string) => void }) {
  const [task, write] = useState(""),
    [key, select] = useState(""),
    [agents, count] = useState(10),
    [err, error] = useState(""),
    [starting, busy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (!lib.live || starting) return;
        busy(true);
        try {
          onRun(
            (
              await post("", {
                case: key || null,
                task: key ? "" : task,
                agents,
              })
            ).id,
          );
        } catch (err) {
          error(String(err));
          busy(false);
        }
      }}
    >
      <h2>New run</h2>
      <p className="explain">
        Give your team a task in a shared Harbor sandbox.
      </p>
      <label>
        Task
        <select value={key} onChange={(e) => select(e.target.value)}>
          <option value="">Custom task</option>
          {lib.cases.map((c) => (
            <option key={c.key} value={c.key}>
              {c.title}
            </option>
          ))}
        </select>
      </label>
      {key ? (
        <p>{lib.cases.find((c) => c.key === key)?.goal}</p>
      ) : (
        <textarea
          required
          maxLength={8000}
          value={task}
          onChange={(e) => write(e.target.value)}
          placeholder="What should the team build?"
        />
      )}
      <div className="config">
        <label>
          Agents
          <input
            type="number"
            value={agents || ""}
            onChange={(e) => count(Number(e.target.value))}
            required
            min={key ? 4 : 2}
            max={100}
          />
        </label>
        <label>
          Sandbox
          <input disabled value={lib.provider} />
        </label>
        <label>
          Model
          <input disabled value="GPT 6.2 Sol" />
        </label>
      </div>
      <p className="explain">
        Starts {agents} concurrent turns. Usage counts toward your Codex quota.
      </p>
      {!lib.live ? (
        <div className="hint">
          Replay mode. Run this command from the project in an authenticated
          Codex session or start the server with <code>GRIMM_LIVE=1</code>.
          <pre>
            uv run python -m grimm --agents {agents}{" "}
            {key
              ? "--case " + key
              : "--task '" +
                (task || "Your task").replaceAll("'", "'\\''") +
                "'"}
          </pre>
        </div>
      ) : (
        <button
          className="primary"
          disabled={starting || (!key && !task.trim())}
        >
          Start run <ArrowUpRight />
        </button>
      )}
      {err && <p role="alert">{err}</p>}
    </form>
  );
}

function Menu({
  runs,
  run,
  pick,
}: {
  runs: Run[];
  run?: Run;
  pick: (id: string) => void;
}) {
  const [open, toggle] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!ref.current?.contains(e.target as Node)) toggle(false);
    }
    addEventListener("pointerdown", outside);
    return () => removeEventListener("pointerdown", outside);
  }, []);
  return (
    <div
      ref={ref}
      className="chooser"
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <button
        className="current"
        aria-expanded={open}
        title="Switch run"
        onClick={() => toggle(!open)}
      >
        <span>{run?.title || "Choose run"}</span>
        <ChevronDown />
      </button>
      {open && (
        <div className="menu">
          <h3>
            <History /> Run history
          </h3>
          {runs.map((r) => (
            <button
              key={r.id}
              onClick={() => {
                pick(r.id);
                toggle(false);
              }}
              aria-pressed={run?.id === r.id}
            >
              <div>
                <strong>{r.title}</strong>
                <small>
                  {r.agents.length} agents · {clock(r.duration)} · {r.status}
                </small>
              </div>
              {r.id === run?.id && <Check />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Workspace({
  run,
  report,
  refresh,
}: {
  run: Run;
  report: (log: Entry[]) => void;
  refresh: () => void;
}) {
  const [events, save] = useState<Entry[]>([]),
    [time, seek] = useState<number | null>(null),
    [playing, play] = useState(false),
    [speed, faster] = useState(1);
  const [selected, select] = useState(""),
    [peer, link] = useState(""),
    [panel, show] = useState(window.innerWidth > 830),
    [list, table] = useState(false);
  const [err, error] = useState("");
  const [query, search] = useState("");
  const live = run.status === "running" && events.at(-1)?.kind !== "end";
  const [tick, advance] = useState(0);
  const duration = Math.max(
    run.duration,
    events.at(-1)?.ms || 0,
    live ? tick : 0,
  );
  useEffect(() => {
    if (!live) return;
    const elapsed = events.at(-1)?.ms || 0;
    const origin = performance.now();
    const handle = setInterval(
      () => advance(elapsed + performance.now() - origin),
      100,
    );
    return () => clearInterval(handle);
  }, [events.length, live]);
  const now = time ?? duration;
  const log = time === null ? events : events.filter((e) => e.ms <= time);
  useEffect(() => {
    let dead = false;
    if (run.status === "running") {
      const s = new EventSource("/api/runs/" + run.id + "/events");
      s.onmessage = (e) => {
        const row = JSON.parse(e.data);
        save((prev) => [...prev, row]);
        if (row.kind === "end") {
          s.close();
          refresh();
        }
      };
      s.addEventListener("close", () => s.close());
      return () => s.close();
    }
    readLog(run.id)
      .then((log) => {
        if (!dead) save(log);
      })
      .catch(() => error("Could not read log."));
    return () => {
      dead = true;
    };
  }, [run.id, run.status]);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const handle = setInterval(() => {
      const stamp = performance.now(),
        dt = (stamp - last) * speed;
      last = stamp;
      seek((t) => Math.min((t ?? 0) + dt, duration));
    }, 32);
    return () => clearInterval(handle);
  }, [playing, speed, duration]);
  useEffect(() => {
    if (time !== null && time >= duration) {
      play(false);
      seek(null);
    }
  }, [time, duration]);
  function choose(id: string) {
    select(id);
    link("");
    show(true);
  }
  function close() {
    if (selected && window.innerWidth > 830) choose("");
    else {
      show(false);
      select("");
      link("");
    }
  }
  function toggle() {
    if (!playing && now >= duration) seek(0);
    play(!playing);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        ["TEXTAREA", "INPUT", "BUTTON", "SELECT", "SUMMARY"].includes(
          (e.target as HTMLElement).tagName,
        )
      )
        return;
      if (e.key === "Escape") close();
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const messages = log.filter((e) => e.kind === "message");
  return (
    <>
      <main>
        <div className="board">
          <div className="tools">
            <div className="controls modes">
              <button aria-pressed={!list} onClick={() => table(false)}>
                <Share2 />
                Graph
              </button>
              <button aria-pressed={list} onClick={() => table(true)}>
                <List />
                Agents
              </button>
            </div>
            <div className="actions">
              <button className="secondary" onClick={() => report(log)}>
                <ClipboardList />
                Run details
              </button>
              {!panel && (
                <button
                  className="secondary"
                  title="Show activity"
                  onClick={() => show(true)}
                >
                  <PanelRightOpen />
                </button>
              )}
            </div>
          </div>
          {list ? (
            <div className="roster">
              <div className="find">
                <input
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Find an agent, role or task…"
                />
              </div>
              {run.agents.map(
                (a, i) =>
                  [a.id, a.task, a.role]
                    .join(" ")
                    .toLowerCase()
                    .includes(query.toLowerCase()) && (
                    <button
                      key={a.id}
                      onClick={() => choose(a.id)}
                      aria-pressed={a.id === selected}
                    >
                      <Sprite index={i} size={38} />
                      <div>
                        <strong>{a.id}</strong>
                        <small>{a.role}</small>
                      </div>
                      <span>{a.task}</span>
                      <div className="list-right">
                        {activity(log, a.id)}
                        <small>
                          {messages.filter((e) => e.agent === a.id).length} sent
                        </small>
                      </div>
                    </button>
                  ),
              )}
            </div>
          ) : (
            <>
              <Graph
                agents={run.agents}
                log={log}
                time={now}
                selected={selected}
                choose={choose}
                pair={(a, b) => {
                  choose(a);
                  link(b);
                }}
              />
              <div className="legend">
                <Users />
                <span>{run.agents.length} agents</span>
                <span className="sep" />
                <MessagesSquare />
                <span>{messages.length} messages</span>
              </div>
            </>
          )}
          {err && <div className="error">{err}</div>}
        </div>
        {panel && (
          <Activity
            key={selected + peer}
            run={run}
            log={log}
            selected={selected}
            peer={peer}
            choose={choose}
            hide={close}
            canSend={live && time === null}
            showReport={() => report(log)}
          />
        )}
      </main>
      <Timeline
        events={events}
        time={now}
        length={duration}
        live={live}
        speed={speed}
        playing={playing}
        play={toggle}
        seek={(v) => {
          play(false);
          seek(v >= duration ? null : v);
        }}
        faster={() => faster(speed === 4 ? 0.5 : speed * 2)}
      />
    </>
  );
}

function App() {
  const [lib, load] = useState<Library>(),
    [id, pick] = useState(location.hash.slice(1)),
    [modal, open] = useState(""),
    [report, view] = useState<Entry[]>([]),
    [err, error] = useState("");
  function select(id: string) {
    location.hash = id;
    pick(id);
    open("");
  }
  async function refresh() {
    try {
      if (window.GRIMM_ARCHIVE) {
        load(window.GRIMM_ARCHIVE.library);
        return;
      }
      const r = await fetch("/api/runs");
      if (!r.ok) throw Error("Could not connect to Open Grimm");
      load(await r.json());
    } catch (e) {
      error(String(e));
    }
  }
  useEffect(() => {
    refresh();
    function update() {
      pick(location.hash.slice(1));
    }
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const run = lib?.runs.find((r) => r.id === id) || lib?.runs[0];
  if (!lib) return <div className="empty">{err || "Opening workspace…"}</div>;
  return (
    <>
      <header>
        <div className="brand">
          <img width="31" alt="" src="/mark.svg" />
          <span>Open Grimm</span>
        </div>
        <span className="slash">/</span>
        <Menu runs={lib.runs} run={run} pick={select} />
        {run && (
          <button
            className={"pill " + run.status}
            onClick={async () => {
              if (run.status === "running") {
                open("stop");
                return;
              }
              view(await readLog(run.id));
              open("report");
            }}
          >
            {run.status === "passed" ? (
              <CircleCheck />
            ) : run.status === "running" ? (
              <Square />
            ) : null}
            {run.status === "running" ? "Stop run" : run.status}
          </button>
        )}
        <div className="right">
          <span className="model">
            <Hexagon /> GPT 6.2 Sol
          </span>
          {run && (
            <a
              href={exportLink(run.id)}
              className="secondary"
              title="Download log"
              download={run.id + ".jsonl"}
            >
              <Download />
              <span>Export log</span>
            </a>
          )}
          <button className="primary" onClick={() => open("new")}>
            <Plus />
            New run
          </button>
        </div>
      </header>
      {run ? (
        <Workspace
          key={run.id}
          run={run}
          refresh={refresh}
          report={(items) => {
            view(items);
            open("report");
          }}
        />
      ) : (
        <div className="empty">Start a run to see your agents.</div>
      )}
      {modal && (
        <Modal close={() => open("")}>
          {modal === "new" ? (
            <NewRun
              lib={lib}
              onRun={async (key) => {
                await refresh();
                select(key);
              }}
            />
          ) : modal === "stop" && run ? (
            <>
              <h2>Stop this run?</h2>
              <p>
                Active agents will be interrupted. The event log will remain
                available.
              </p>
              <button
                className="primary"
                onClick={async () => {
                  await post("/" + run.id + "/stop");
                  open("");
                }}
              >
                Stop agents
              </button>
            </>
          ) : (
            run && <Report run={run} log={report} />
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
