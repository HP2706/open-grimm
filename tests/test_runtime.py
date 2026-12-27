import asyncio
import json
from contextlib import asynccontextmanager

import pytest
import websockets
from fastapi.testclient import TestClient
from harbor.environments.base import BaseEnvironment
from harbor.environments.factory import EnvironmentFactory
from harbor.models.trial.config import EnvironmentConfig

from grimm import api, engine
from grimm.codex import MODEL
from grimm.mail import Mail
from grimm.sandbox import create, provider_config
from grimm.team import roster


def test_mail(tmp_path, monkeypatch):
    monkeypatch.delenv("GRIMM_HP_STACK", raising=False)
    m = Mail(tmp_path, roster(10), lambda *a, **kw: None)
    assert len(m.list_agents("Atlas")["agents"]) == 9
    m.send_message("Atlas", ["Nova", "Nova", "Lyra"], "hi")
    assert len(m.inbox("Nova", ack=True)) == 1
    assert m.inbox("Nova") == []
    assert len(m.inbox("Lyra")) == 1
    m.send_message("Atlas", "all", "test")
    assert len(m.inbox("Nova", unread=False)) == 2
    assert len(m.list_messages("Atlas", "Nova", "Atlas")) == 1
    assert len(m.list_messages("Atlas", offset=1, limit=1)) == 1
    for target in ["missing", "Atlas", ["all"], []]:
        with pytest.raises(ValueError):
            m.send_message("Atlas", target, "no")
    with pytest.raises(ValueError):
        m.send_message("Atlas", "Nova", "no", wake=True)


def test_native_harbor(tmp_path):
    p = provider_config("docker")
    assert isinstance(p, EnvironmentConfig)
    assert isinstance(create(tmp_path, p), BaseEnvironment)
    assert (
        provider_config('{"type":"modal","kwargs":{"app_name":"test"}}').kwargs[
            "app_name"
        ]
        == "test"
    )
    assert "daytona" in EnvironmentFactory.registered_names()
    assert provider_config("local:Provider").import_path == "local:Provider"


async def test_multiplex_100(tmp_path, monkeypatch):
    """In-process wire test. All requests overlap, including a steer and 100 tool calls."""
    monkeypatch.delenv("GRIMM_HP_STACK", raising=False)
    launched = set()
    tool_replies = set()
    all_started = asyncio.Event()
    release = asyncio.Event()
    steering = []

    async def peer(ws):
        async def send(**data):
            await ws.send(json.dumps(data))

        async for message in ws:
            e = json.loads(message)
            method = e.get("method")
            if method == "initialized":
                continue
            if method is None:
                assert e["result"]["success"]
                tool_replies.add(e["id"])
                if len(tool_replies) == 100:
                    all_started.set()
                continue
            p = e["params"]
            result = {}
            if method == "thread/start":
                assert p["model"] == MODEL and not p["allowProviderModelFallback"]
                result = {"model": MODEL, "thread": {"id": str(e["id"])}}
            elif method == "turn/start":
                tid = p["threadId"]
                launched.add(tid)
                result = {"turn": {"id": "active-" + tid}}
                await send(
                    id="tool-" + tid,
                    method="item/tool/call",
                    params=dict(
                        threadId=tid,
                        tool="send_message",
                        arguments=dict(to="all", message="hello"),
                    ),
                )
            elif method == "turn/steer":
                steering.append(p)
                release.set()
            await send(id=e["id"], result=result)
            if release.is_set() and method == "turn/steer":
                for tid in reversed(sorted(launched)):
                    await send(
                        method="turn/completed",
                        params={
                            "threadId": tid,
                            "turn": {"id": "active-" + tid, "status": "completed"},
                        },
                    )

    class Empty:
        async def download_dir(self, *args):
            pass

    @asynccontextmanager
    async def box(*args):
        yield Empty()

    monkeypatch.setattr(engine, "devbox", box)
    async with websockets.serve(peer, "127.0.0.1", 0) as listener:
        port = listener.sockets[0].getsockname()[1]
        monkeypatch.setenv("GRIMM_CODEX_URL", f"ws://127.0.0.1:{port}")
        run = engine.Run(None, 100, "Wire test only", root=tmp_path)
        task = asyncio.create_task(run.execute())
        await asyncio.wait_for(all_started.wait(), 10)
        assert len(launched) == len(run.rpc.active) == 100
        await run.rpc.steer("Atlas", "Finish")
        assert await asyncio.wait_for(task, 10) == "completed"
        assert steering[0]["expectedTurnId"] == "active-" + steering[0]["threadId"]
    assert len([e for e in run.events if e["kind"] == "message"]) == 101
    assert len([e for e in run.events if e["kind"] == "done"]) == 100


def test_replay_api(monkeypatch, tmp_path):
    monkeypatch.setattr(api, "ROOT", tmp_path)
    monkeypatch.setattr(api, "LIVE", False)
    with TestClient(api.app) as c:
        library = c.get("/api/runs").json()
        assert len(library["cases"]) == len(library["runs"]) == 5
        row = library["runs"][0]
        url = "/api/runs/" + row["id"]
        lines = c.get(url + "/log").text.splitlines()
        stream = c.get(
            url + "/events", headers={"Last-Event-ID": str(len(lines) - 2)}
        ).text
        assert stream.count("id: ") == 1 and lines[-1] in stream
        assert c.get("/api/runs/missing/log").status_code == 404
        assert (
            c.post(
                "/api/runs", json={"case": "deploy"}, headers={"X-Grimm": "1"}
            ).status_code
            == 403
        )
        monkeypatch.setattr(api, "LIVE", True)
        assert (
            c.post(
                "/api/runs",
                json={"case": "deploy"},
                headers={"origin": "http://other", "X-Grimm": "1"},
            ).status_code
            == 403
        )
        assert (
            c.post(
                "/api/runs", json={"agents": 101}, headers={"X-Grimm": "1"}
            ).status_code
            == 422
        )


async def test_cancellation_releases_sandbox_and_interrupts_turns(
    monkeypatch, tmp_path
):
    monkeypatch.delenv("GRIMM_HP_STACK", raising=False)
    monkeypatch.delenv("GRIMM_SOURCE", raising=False)
    state = []
    active = asyncio.Event()

    class Peer:
        async def start(self, a, *args):
            return a

        async def turn(self, a, *args):
            state.append(a)
            if len(state) == 2:
                active.set()
            await asyncio.Event().wait()

    @asynccontextmanager
    async def box(*args):
        try:
            yield object()
        finally:
            state.append("released")

    @asynccontextmanager
    async def server(*args):
        yield Peer()

    monkeypatch.setattr(engine, "devbox", box)
    monkeypatch.setattr(engine, "server", server)
    run = engine.Run(None, 2, "Test", root=tmp_path)
    job = asyncio.create_task(run.execute())
    await asyncio.wait_for(active.wait(), 2)
    job.cancel()
    with pytest.raises(asyncio.CancelledError):
        await job
    assert state[-1] == "released" and run.events[-1]["status"] == "cancelled"


def test_source_filter(tmp_path):
    from grimm.project import snapshot

    src = tmp_path / "src"
    src.mkdir()
    for name in (".env", "config.pem", "main.py"):
        (src / name).write_text("sample")
    (src / "link").symlink_to(src / "main.py")
    assert snapshot(src, tmp_path / "copy") == 1
    assert (tmp_path / "copy" / "main.py").read_text() == "sample"


def test_live_controls(monkeypatch, tmp_path):
    """Exercise HTTP control paths without billing a model turn."""
    import time
    from threading import Event

    monkeypatch.setattr(api, "ROOT", tmp_path)
    monkeypatch.setattr(api, "LIVE", True)
    ready = Event()

    class Stub(engine.Run):
        def __init__(self, *args):
            super().__init__(*args, root=tmp_path)

        async def execute(self):
            self.rpc = self
            self.active = {"Atlas"}
            ready.set()
            try:
                await asyncio.Event().wait()
            finally:
                self.emit("end", status="cancelled")

        async def steer(self, agent, text):
            self.emit("message", "Operator", to=agent, text=text)

    monkeypatch.setattr(api, "Run", Stub)
    with TestClient(api.app, headers={"X-Grimm": "1"}) as c:
        job = c.post("/api/runs", json={"case": "deploy", "agents": 10})
        assert job.status_code == 200 and ready.wait(2)
        url = "/api/runs/" + job.json()["id"]
        assert c.post("/api/runs", json={"case": "deploy"}).status_code == 409
        assert (
            c.post(
                url + "/message", json={"agent": "Atlas", "text": "test"}
            ).status_code
            == 200
        )
        assert c.post(url + "/stop").status_code == 200
        for _ in range(50):
            if not api.running:
                break
            time.sleep(0.01)
        assert not api.running
        log = c.get(url + "/log").text.splitlines()
        assert json.loads(log[1])["to"] == "Atlas"
        assert json.loads(log[-1])["status"] == "cancelled"
