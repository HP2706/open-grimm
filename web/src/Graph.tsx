import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, Plus, Minus, Scan, X, LocateFixed } from "lucide-react";
import { Sprite } from "./Sprite";
import { activity, type Agent, type Entry } from "./model";

// Resize-aware render-prop primitive following ui-lib’s Scaling Agents Figure API.
export function Figure({
  title,
  children,
}: {
  title: string;
  children: (width: number, height: number) => ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [size, measure] = useState([0, 0]);
  useLayoutEffect(() => {
    const resize = new ResizeObserver(([e]) =>
      measure([e.contentRect.width, e.contentRect.height]),
    );
    resize.observe(ref.current!);
    return () => resize.disconnect();
  }, []);
  return (
    <figure aria-label={title} ref={ref}>
      {size[0] > 0 ? children(size[0], size[1]) : null}
    </figure>
  );
}
type Props = {
  agents: Agent[];
  log: Entry[];
  time: number;
  selected: string;
  choose: (id: string) => void;
  pair: (a: string, b: string) => void;
};
type Point = { x: number; y: number };
function position(i: number, n: number) {
  if (n === 10)
    return [
      [475, 280],
      [268, 173],
      [682, 173],
      [475, 472],
      [144, 65],
      [845, 300],
      [710, 507],
      [97, 317],
      [805, 69],
      [241, 507],
    ][i];
  const group = (i - 1) % 3;
  if (i === 0) return [475, 300];
  const angle = (group * 2 * Math.PI) / 3 - Math.PI / 2;
  const tier = Math.floor((i - 1) / 3);
  const levels = Math.ceil((n - 1) / 3);
  if (!tier) return [475 + Math.cos(angle) * 218, 300 + Math.sin(angle) * 160];
  const ring = Math.floor(Math.sqrt(tier));
  const j = tier - ring ** 2;
  const count = Math.min(2 * ring + 1, levels - ring ** 2);
  const theta = angle + ((j + 0.5) / count - 0.5) * 1.98;
  return [
    475 + Math.cos(theta) * (205 + ring * 182),
    300 + Math.sin(theta) * (164 + ring * 139),
  ];
}
function Network({
  width,
  height,
  agents,
  log,
  time,
  selected,
  choose,
  pair,
}: Props & { width: number; height: number }) {
  const [view, set] = useState({ x: 0, y: 0, k: 1 });
  const [hover, focus] = useState("");
  const drag = useRef<{ x: number; y: number } | null>(null);
  const points: Record<string, Point> = {};
  const portrait = width < 530 && height > width * 1.35 && agents.length === 10;
  let maxX = portrait ? 0 : 470,
    maxY = portrait ? 0 : 301;
  agents.forEach(({ id }, i) => {
    const [x, y] = position(i, agents.length);
    if (portrait) {
      const [a, b] = [
        [0, -10],
        [-128, -164],
        [128, -164],
        [0, 194],
        [0, -329],
        [152, 40],
        [142, 254],
        [-152, 45],
        [154, -343],
        [-142, 254],
      ][i];
      points[id] = { x: a, y: b };
      maxX = 208;
      maxY = 398;
      return;
    }
    points[id] = { x: x - 475, y: y - 290 };
    maxX = Math.max(maxX, Math.abs(x - 475) + 59);
    maxY = Math.max(maxY, Math.abs(y - 290) + 64);
  });
  const fit = Math.min(
    (width - 28) / (maxX * 2),
    (height - 103) / (2 * maxY),
    1.38,
  );
  const scale = fit * view.k;
  const active = hover || selected;
  type Link = {
    a: string;
    b: string;
    n: number;
    ms: number;
    main: boolean;
    reverse: boolean;
  };
  const links = new Map<string, Link>();
  const add = (a: string, b: string, ms: number) => {
    const key = [a, b].sort().join("/");
    const item = links.get(key) || {
      a,
      b,
      n: 0,
      ms: 0,
      main: ms === 0,
      reverse: false,
    };
    item.n += ms > 0 ? 1 : 0;
    item.ms = ms;
    item.reverse = item.a !== a;
    links.set(key, item);
  };
  for (const a of agents) if (a.parent) add(a.id, a.parent, 0);
  log.forEach((e) => {
    if (e.kind === "message" && e.agent && points[e.agent] && e.to) {
      if (e.to === "all")
        agents.forEach((a) => {
          if (a.id !== e.agent) add(e.agent!, a.id, e.ms);
        });
      else if (points[e.to]) add(e.agent, e.to, e.ms);
    }
  });
  const zoom = (factor: number, x = 0, y = 0) =>
    set((last) => {
      const k = Math.max(0.55, Math.min(16, last.k * factor)),
        r = k / last.k;
      return { k, x: x - (x - last.x) * r, y: y - (y - last.y) * r };
    });
  const center = (id: string) => {
    const k = Math.max(1.35, 1.17 / fit);
    set({ x: -points[id].x * fit * k, y: -points[id].y * fit * k, k });
  };
  const reset = () => set({ x: 0, y: 0, k: 1 });
  const neighbours = new Set(
    [...links.values()]
      .filter((e) => e.a === active || e.b === active)
      .flatMap((e) => [e.a, e.b]),
  );
  return (
    <div
      className="network"
      onWheel={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        zoom(
          Math.exp(-e.deltaY * 0.0018),
          e.clientX - b.left - width / 2,
          e.clientY - b.top - height / 2,
        );
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button,[role=button]")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX - view.x, y: e.clientY - view.y };
      }}
      onPointerMove={(e) => {
        if (drag.current)
          set({
            ...view,
            x: e.clientX - drag.current.x,
            y: e.clientY - drag.current.y,
          });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <div
        className="scene"
        style={{
          top: portrait ? "52%" : undefined,
          transform:
            "translate(" + view.x + "px," + view.y + "px) scale(" + scale + ")",
          transition: drag.current ? "none" : undefined,
        }}
      >
        <svg className="wires">
          {[...links.values()].map(({ a, b, n, main, ms, reverse }) => {
            const one = points[a],
              two = points[b],
              dx = two.x - one.x,
              dy = two.y - one.y;
            const near = !active || a === active || b === active;
            let bend = (dx * dy > 0 ? 1 : -1) * 0.14;
            if (!main) bend = dx > 0 ? -0.26 : 0.26;
            if (agents.length === 10 && !main) {
              if (a === "Sage") bend = -0.29;
              if (a === "Reed") bend = 0.09;
              if (a === "Iris") bend = 0.25;
            }
            const x = (one.x + two.x) / 2 - dy * bend,
              y = (one.y + two.y) / 2 + dx * bend;
            const coord = (t: number) => ({
              x: (1 - t) ** 2 * one.x + 2 * t * (1 - t) * x + t * t * two.x,
              y: (1 - t) ** 2 * one.y + 2 * t * (1 - t) * y + t * t * two.y,
            });
            const mid = coord(
              a === "Iris" && !main
                ? 0.36
                : a === "Orion" && b === "Atlas"
                  ? 0.31
                  : portrait && a === "Echo"
                    ? 0.62
                    : portrait && a === "Reed"
                      ? 0.4
                      : 0.5,
            );
            const f = Math.min(1, Math.max(0, (time - ms) / 1600)),
              p = coord(reverse ? 1 - f : f);
            const path =
              "M" +
              one.x +
              "," +
              one.y +
              " Q" +
              x +
              "," +
              y +
              " " +
              two.x +
              "," +
              two.y;
            const tone =
              near && active
                ? "#7853d8"
                : n
                  ? main
                    ? "#a897dc"
                    : "#b4abcc"
                  : "#d5d4db";
            return (
              <g
                key={a + b}
                opacity={near ? 1 : 0.2}
                role="button"
                aria-label={
                  a +
                  " and " +
                  b +
                  ", " +
                  n +
                  (n === 1 ? " message" : " messages")
                }
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") pair(a, b);
                }}
                onClick={() => pair(a, b)}
              >
                <title>{a + " ↔ " + b + " · " + n + " deliveries"}</title>
                <path
                  d={path}
                  fill="none"
                  stroke={tone}
                  strokeWidth={1.35 + Math.min(n, 6) * 0.68}
                  strokeDasharray={main && n ? "" : "5 5"}
                />
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="22"
                />
                {n > 0 && (
                  <g
                    transform={"translate(" + mid.x + "," + mid.y + ")"}
                    className="edgecount"
                  >
                    <rect
                      x="-12"
                      y="-10"
                      width={n > 9 ? 30 : 24}
                      height="20"
                      rx="10"
                      stroke="#ded6f1"
                      fill="#fcfaff"
                    />
                    <text
                      textAnchor="middle"
                      y="4"
                      fontSize="12"
                      fontWeight="550"
                      fill="#7859b3"
                    >
                      {n}
                    </text>
                  </g>
                )}
                {ms > 0 && f < 1 && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r="6"
                    fill="#7948ef"
                    stroke="white"
                    strokeWidth="2"
                  />
                )}
              </g>
            );
          })}
        </svg>
        {agents.map((a, i) => {
          const p = points[a.id],
            state = activity(log, a.id),
            ok = state === "Done",
            fail = state === "Failed" || state === "Error";
          return (
            <button
              aria-label={"Inspect " + a.id}
              className={
                "node " +
                (i === 0 ? "chief " : "") +
                (selected === a.id ? "selected " : "") +
                (active && a.id !== active && !neighbours.has(a.id)
                  ? "faint"
                  : "")
              }
              key={a.id}
              style={{ left: p.x, top: p.y }}
              onClick={() => {
                choose(a.id);
                if (scale < 0.59 && width > 530) center(a.id);
              }}
              onDoubleClick={() => center(a.id)}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") focus(a.id);
              }}
              onPointerLeave={() => focus("")}
              title={a.task + " · " + state}
            >
              <span className="tile">
                <Sprite index={i} size={i === 0 ? 62 : 49} />
                <i className={"state " + state}>
                  {ok ? (
                    <Check size={12} strokeWidth={3} />
                  ) : fail ? (
                    <X size={12} />
                  ) : null}
                </i>
              </span>
              <span className="caption">
                <strong>{a.id}</strong>
                <small>{a.role}</small>
              </span>
            </button>
          );
        })}
      </div>
      <div className="zoom controls">
        {selected && (
          <button title="Center agent" onClick={() => center(selected)}>
            <LocateFixed />
          </button>
        )}
        <button title="Zoom out" onClick={() => zoom(1 / 1.23)}>
          <Minus />
        </button>
        <button className="percent" onClick={reset} title="Reset zoom">
          {Math.round(view.k * 100)}%
        </button>
        <button title="Zoom in" onClick={() => zoom(1.23)}>
          <Plus />
        </button>
        <span className="sep" />
        <button title="Fit graph" onClick={reset}>
          <Scan />
        </button>
      </div>
    </div>
  );
}

export function Graph(props: Props) {
  return (
    <Figure title="Agent network">
      {(width, height) => <Network {...props} width={width} height={height} />}
    </Figure>
  );
}
