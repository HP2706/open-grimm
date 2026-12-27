import { Play, Pause, SkipBack, SkipForward, Radio } from "lucide-react";
import { clock, type Entry } from "./model";
type Props = {
  time: number;
  length: number;
  speed: number;
  playing: boolean;
  events: Entry[];
  live: boolean;
  play: () => void;
  seek: (x: number) => void;
  faster: () => void;
};
export function Timeline({
  time,
  length,
  speed,
  playing,
  events,
  live,
  play,
  seek,
  faster,
}: Props) {
  const steps = events.filter((e) =>
    ["message", "command", "check", "response", "started"].includes(e.kind),
  );
  const pct = (time / Math.max(1, length)) * 100;
  const bars = Array.from({ length: 148 }, () => ({ n: 0, msg: false }));
  for (const e of steps) {
    const b =
      bars[Math.min(147, Math.floor((e.ms / Math.max(1, length)) * 148))];
    b.n++;
    b.msg ||= e.kind === "message";
  }
  return (
    <footer>
      <div className="transport">
        <button
          title="Previous event"
          onClick={() => seek(steps.findLast((e) => e.ms < time - 5)?.ms || 0)}
        >
          <SkipBack />
        </button>
        <button
          title={playing ? "Pause" : "Play replay"}
          className="play"
          onClick={play}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          title="Next event"
          onClick={() => seek(steps.find((e) => e.ms > time + 5)?.ms || length)}
        >
          <SkipForward />
        </button>
      </div>
      <div className="counter">
        {clock(time)} <span>/ {clock(length)}</span>
      </div>
      <label className="track">
        <div className="bars">
          {bars.map((b, i) => (
            <i
              key={i}
              style={{
                height: Math.min(27, 4 + b.n * 6),
                background:
                  i / 1.48 > pct
                    ? "#e1e0e6"
                    : b.msg
                      ? "#8560e5"
                      : b.n
                        ? "#a897dd"
                        : "#d5cdec",
              }}
            />
          ))}
        </div>
        <div className="rail" style={{ width: pct + "%" }} />
        <input
          type="range"
          min={0}
          max={Math.max(1, length)}
          step="1"
          value={Math.round(time)}
          onChange={(e) => seek(+e.target.value)}
          aria-label="Playback position"
        />
      </label>
      <button className="speed" onClick={faster} title="Playback speed">
        {speed}×
      </button>
      {live && (
        <button className="live" onClick={() => seek(length)}>
          <Radio /> Live
        </button>
      )}
    </footer>
  );
}
