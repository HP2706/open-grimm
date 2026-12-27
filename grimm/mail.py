"""Run-local addressing. Optionally delegate storage and receipts to HP Stack."""

import importlib.util
import os
import subprocess
import sys
import time
import uuid
from datetime import UTC, datetime
from pathlib import Path

from .codex import MODEL


def hp_module():
    path = os.getenv("GRIMM_HP_STACK")
    if not path:
        return None
    target = Path(path) / "agent-messaging/scripts/agent_message.py"
    spec = importlib.util.spec_from_file_location("grimm_hp_mail", target)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


class Mail:
    def __init__(self, root, agents, emit):
        self.path = root / "mail"
        self.path.mkdir()
        self.agents = {a["id"]: a for a in agents}
        self.emit = emit
        self.rows = []
        self.receipts = set()
        self.hp = hp_module()
        if self.hp:
            # Give every devbox its own repository identity, even under another checkout.
            subprocess.run(["git", "init", "-q", str(self.path)], check=True)
            for name in self.agents:
                self.hp.registration_event(
                    "register",
                    str(self.path),
                    "other",
                    name,
                    MODEL,
                    1800,
                    "active-turn",
                )
        self.last = {name: time.time() for name in self.agents}
        self.finished = set()

    def finish(self, name):
        if self.hp:
            self.hp.registration_event(
                "unregister", str(self.path), "other", name, MODEL, 1800
            )
        self.finished.add(name)

    def list_agents(self, name, active_only=False, within_minutes=None):
        rows = []
        for key, a in self.agents.items():
            if name == key or active_only and key in self.finished:
                continue
            idle = (time.time() - self.last[key]) / 60
            if within_minutes is not None and idle > within_minutes:
                continue
            rows.append(
                dict(
                    **a,
                    model=MODEL,
                    idle_minutes=int(idle),
                    status="idle" if key in self.finished else "active-turn",
                )
            )
        return dict(self_id=name, agents=rows)

    def send_message(self, name, to, message, wake=False):
        if wake:
            raise ValueError("Wake disabled by the one-turn budget")
        targets = list(dict.fromkeys(to if isinstance(to, list) else [to]))
        if to != "all" and (
            not targets or any(t not in self.agents or t == name for t in targets)
        ):
            raise ValueError(
                "Specify a peer ID, nonempty list of peer IDs, or the string all"
            )
        if not message.strip() or len(message) > 3000:
            raise ValueError("Message must contain 1–3000 characters")
        if self.hp:
            key = self.hp.send_message(self.path, name, to, message).message_id
        else:
            key = uuid.uuid4().hex
        for target in targets:
            self.rows.append(
                dict(
                    id=key,
                    created_at=datetime.now(UTC).isoformat(),
                    sender=name,
                    recipient=target,
                    body=message,
                )
            )
            self.emit("message", name, to=target, text=message, messageId=key)
        return dict(
            queued=True,
            message_id=key,
            recipients=[dict(recipient=t, status="mailbox") for t in targets],
        )

    @staticmethod
    def clean(items):
        return [r.model_dump(exclude={"workspace", "repository"}) for r in items]

    def inbox(self, name, ack=False, unread=True):
        if self.hp:
            return self.clean(self.hp.read_inbox(self.path, name, unread, ack))
        rows = [
            r
            for r in self.rows
            if r["recipient"] in (name, "all")
            and (not unread or (r["id"], name) not in self.receipts)
        ]
        if ack:
            self.receipts.update((r["id"], name) for r in rows)
        return rows

    def list_messages(
        self, name, agent_id=None, peer_id=None, within_minutes=None, limit=50, offset=0
    ):
        if not 1 <= limit <= 200 or offset < 0 or (peer_id and not agent_id):
            raise ValueError("Invalid history filter")
        if self.hp:
            return self.clean(
                self.hp.list_messages(
                    self.path, agent_id, peer_id, within_minutes, limit, offset
                )
            )
        rows = []
        for r in reversed(self.rows):
            pair = (r["sender"], r["recipient"])
            if agent_id and agent_id not in pair:
                continue
            if peer_id and peer_id not in pair:
                continue
            if (
                within_minutes is not None
                and time.time() - datetime.fromisoformat(r["created_at"]).timestamp()
                > 60 * within_minutes
            ):
                continue
            rows.append(r)
        return rows[offset : offset + limit]
