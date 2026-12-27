"""Single-operator monitor. Serve on loopback. Write access must be enabled explicitly."""

import asyncio
import json
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .cases import CASES
from .engine import ROOT, Run, read_log
from .sandbox import provider_config

PROJECT = Path(__file__).resolve().parents[1]
SAMPLES = PROJECT / "examples"
PROVIDER = os.getenv("GRIMM_PROVIDER", "docker")
LIVE = os.getenv("GRIMM_LIVE") == "1"
running = {}


@asynccontextmanager
async def lifespan(app):
    yield
    jobs = [j for _, j in running.values()]
    for job in jobs:
        job.cancel()
    await asyncio.gather(*jobs, return_exceptions=True)


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None)
app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["127.0.0.1", "localhost", "[::1]", "testserver"],
)


@app.middleware("http")
async def restrict(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        if (
            not LIVE
            or request.headers.get("x-grimm") != "1"
            or request.headers.get("origin", str(request.base_url).rstrip("/"))
            != str(request.base_url).rstrip("/")
        ):
            return JSONResponse(
                {"detail": "Live controls require same-origin access and GRIMM_LIVE=1"},
                403,
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"
    )
    return response


def path_for(id):
    if re.fullmatch("og-[0-9a-f]{12}", id):
        for root in (ROOT, SAMPLES):
            p = root / id / "events.jsonl"
            if p.is_file():
                return p
    raise HTTPException(404, "Unknown run")


@app.get("/api/runs")
def runs():
    items = {}
    for root in (ROOT, SAMPLES):
        for path in root.glob("og-*/events.jsonl"):
            key = path.parent.name
            if key in items:
                continue
            log = read_log(path)
            if not log:
                continue
            status = log[-1].get(
                "status", "running" if key in running else "interrupted"
            )
            items[key] = {**log[0], "status": status, "duration": log[-1]["ms"]}
    config = provider_config(PROVIDER)
    return dict(
        runs=sorted(items.values(), key=lambda i: i["created"], reverse=True),
        live=LIVE,
        provider=config.import_path or config.type.value,
        cases=[dict(key=k, title=v.title, goal=v.goal) for k, v in CASES.items()],
    )


@app.get("/api/runs/{id}/log")
def download(id: str):
    return FileResponse(
        path_for(id), media_type="application/x-ndjson", filename=id + ".jsonl"
    )


@app.get("/api/runs/{id}/events")
async def events(id: str, request: Request):
    path = path_for(id)

    async def stream():
        idx = int(request.headers.get("last-event-id", "-1")) + 1
        with path.open() as f:
            while not await request.is_disconnected():
                pos = f.tell()
                line = f.readline()
                if not line.endswith("\n"):
                    if id not in running:
                        break
                    f.seek(pos)
                    await asyncio.sleep(0.2)
                    continue
                e = json.loads(line)
                if e["seq"] >= idx:
                    yield f"id: {e['seq']}\ndata: {line}\n"
                if e["kind"] == "end":
                    break
        yield "event: close\ndata: {}\n\n"

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class Start(BaseModel):
    case: str | None = None
    task: str = Field(default="", max_length=8000)
    agents: int = Field(default=10, ge=2, le=100)


@app.post("/api/runs")
async def launch(data: Start):
    if running:
        raise HTTPException(409, "Finish the current run first")
    if data.case and data.case not in CASES:
        raise HTTPException(422, "Unknown exercise")
    try:
        job = Run(data.case, data.agents, data.task, PROVIDER)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc

    async def execute():
        try:
            await job.execute()
        finally:
            running.pop(job.id, None)

    task = asyncio.create_task(execute())
    running[job.id] = (job, task)
    return {"id": job.id}


class Note(BaseModel):
    agent: str
    text: str = Field(min_length=1, max_length=3000)


@app.post("/api/runs/{id}/message")
async def message(id: str, data: Note):
    job = running.get(id, (None,))[0]
    if not job or not job.rpc or data.agent not in job.rpc.active:
        raise HTTPException(409, "This agent no longer has an active turn")
    try:
        await job.rpc.steer(data.agent, data.text)
    except (RuntimeError, TimeoutError, KeyError) as e:
        raise HTTPException(409, "The agent could not receive this message") from e
    return {"sent": True}


@app.post("/api/runs/{id}/stop")
async def stop(id: str):
    if id not in running:
        raise HTTPException(409, "Run already stopped")
    task = running[id][1]
    if not task.cancelling():
        task.cancel()
    return {"stopping": True}


if (PROJECT / "web/dist").is_dir():
    app.mount("/", StaticFiles(directory=PROJECT / "web/dist", html=True))
