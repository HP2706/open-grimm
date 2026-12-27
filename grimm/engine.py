import asyncio
import json
import os
import shlex
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path

from .cases import CASES
from .codex import MODEL, server
from .mail import Mail
from .project import seed
from .sandbox import devbox, provider_config
from .team import TOOLS, Toolbox, assignment, roster, tool

ROOT = Path(os.environ.get("GRIMM_RUNS", "runs")).resolve()


def read_log(path):
    events = []
    with path.open() as f:
        for line in f:
            if line.endswith("\n"):
                events.append(json.loads(line))
    return events


def verify(result, expected):
    try:
        actual = json.loads(result.stdout)
        # Exclude bools that compare equal to numeric zero or one.
        return result.return_code == 0 and json.dumps(
            actual, sort_keys=True
        ) == json.dumps(expected, sort_keys=True)
    except (ValueError, TypeError):
        return False


class Run:
    def __init__(self, key, count=10, prompt="", provider="docker", root=ROOT):
        self.case = CASES[key] if key else None
        self.agents = roster(count, self.case)
        self.prompt = self.case.brief() if self.case else prompt.strip()
        if not self.prompt:
            raise ValueError("A task is required")
        if not self.case and os.getenv("GRIMM_INSTRUCTIONS"):
            self.prompt += (
                "\nTeam guidance\n"
                + Path(os.environ["GRIMM_INSTRUCTIONS"]).read_text()[:10000]
            )
        self.config = provider_config(provider)
        self.id = "og-" + uuid.uuid4().hex[:12]
        self.path = root / self.id
        self.path.mkdir(mode=0o700, parents=True)
        self.start = time.monotonic()
        self.events = []
        self.rpc = None
        self.failed = []
        self.emit(
            "run",
            id=self.id,
            title=self.case.title if self.case else self.prompt[:64],
            case=key,
            agents=self.agents,
            model=MODEL,
            provider=str(self.config.import_path or self.config.type.value),
            task=self.prompt,
            created=datetime.now(UTC).isoformat(),
        )

    def emit(self, kind, agent=None, **data):
        item = dict(
            seq=len(self.events),
            ms=round(1000 * (time.monotonic() - self.start)),
            kind=kind,
            agent=agent,
            **data,
        )
        with (self.path / "events.jsonl").open("a") as f:
            f.write(json.dumps(item, ensure_ascii=False) + "\n")
        self.events.append(item)

    async def work(self, agent, tools, gate):
        name = agent["id"]
        try:
            specs = (
                TOOLS
                if self.case
                else TOOLS
                + [tool("wait_assignment", "Wait for incoming instructions.")]
            )
            tid = await self.rpc.start(name, specs, self.path / "mail")
            await gate.wait()
            prompt = f"You are {name}, {agent['role']}. Shared devbox. The host is read-only. sandbox_exec runs inside a separate writable Harbor container in /work. {assignment(agent, self.agents, self.case)}\n{self.prompt}\nUse only sandbox_exec and supplied team tools, max 12 calls. Do not poll. Keep messages under 300 characters and final response under 60 words."
            async with asyncio.timeout(240):
                await self.rpc.turn(name, tid, prompt)
            self.emit("done", name)
        except Exception as exc:
            self.failed.append(name)
            self.emit("failed", name, text=str(exc)[:700] or type(exc).__name__)
            await gate.abort()
        finally:
            tools.finished[name].set()
            tools.mail.finish(name)

    async def grade(self, env):
        if not self.case:
            return None
        passed = 0
        for i, (x, expected) in enumerate(self.case.vectors):
            result = await env.exec(
                "printf '%s' " + shlex.quote(json.dumps(x)) + " | python3 solve.py",
                cwd="/work",
                timeout_sec=10,
            )
            ok = verify(result, expected)
            passed += int(ok)
            self.emit(
                "check",
                text=f"Case {i + 1}",
                passed=ok,
                input=x,
                expected=expected,
                output=(result.stdout or "")[:2000],
                stderr=(result.stderr or "")[:1200],
            )
        return passed == len(self.case.vectors)

    async def execute(self):
        outcome = "failed"
        try:
            async with devbox(self.path, self.config) as env:
                if not self.case:
                    await seed(env, self.path, self.emit)
                mail = Mail(self.path, self.agents, self.emit)
                tools = Toolbox(mail, env, self.emit)
                self.emit(
                    "environment", text="HP Stack" if mail.hp else "Built-in mailbox"
                )
                async with server(self.path / "mail", tools, self.emit) as rpc:
                    self.rpc = rpc
                    gate = asyncio.Barrier(len(self.agents))
                    async with asyncio.TaskGroup() as group:
                        for a in self.agents:
                            group.create_task(self.work(a, tools, gate))
                self.rpc = None
                ok = await self.grade(env)
                if self.case:
                    for name in ("solve", "a", "b", "c", "test_a", "test_b", "test_c"):
                        item = await env.exec(
                            f"test -f {name}.py && head -c 24000 {name}.py",
                            cwd="/work",
                            timeout_sec=5,
                        )
                        if not item.return_code:
                            self.emit("file", text=name + ".py", source=item.stdout)
                else:
                    output = self.path / "output"
                    await env.download_dir("/work", output)
                    # Preview a bounded subset of text artifacts. Never execute them here.
                    for file in sorted(output.rglob("*")):
                        if (
                            file.is_symlink()
                            or not file.is_file()
                            or file.stat().st_size > 24000
                            or file.name.startswith(".")
                        ):
                            continue
                        try:
                            text = file.read_text()
                        except UnicodeDecodeError:
                            continue
                        if "\x00" not in text:
                            self.emit(
                                "file", text=str(file.relative_to(output)), source=text
                            )
                            if sum(e["kind"] == "file" for e in self.events) >= 30:
                                break
                if not self.failed and ok is not False:
                    outcome = "passed" if self.case else "completed"
        except asyncio.CancelledError:
            outcome = "cancelled"
            raise
        except Exception as e:
            self.emit("error", text=str(e)[:800] or type(e).__name__)
        finally:
            self.rpc = None
            self.emit("end", status=outcome)
        return outcome
