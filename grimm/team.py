import asyncio
import time
from collections import Counter

STR = {"type": "string"}
BOOL = {"type": "boolean"}
NUM = {"type": "integer", "minimum": 0}


def tool(name, description, required=(), **properties):
    return dict(
        type="function",
        name=name,
        description=description,
        inputSchema=dict(
            type="object",
            properties=properties,
            required=list(required),
            additionalProperties=False,
        ),
    )


TOOLS = [
    tool(
        "list_agents",
        "Discover peers and roles in this run.",
        active_only=BOOL,
        within_minutes=NUM,
    ),
    tool(
        "send_message",
        "Queue mail to one ID, ID list or 'all'. Wake is disabled.",
        ("to", "message"),
        to={"oneOf": [STR, dict(type="array", items=STR)]},
        message=STR,
        wake=BOOL,
    ),
    tool(
        "inbox",
        "Read direct messages and broadcasts. ack marks mail read.",
        unread=BOOL,
        ack=BOOL,
    ),
    tool(
        "list_messages",
        "Newest-first history. peer_id requires agent_id.",
        agent_id=STR,
        peer_id=STR,
        within_minutes=NUM,
        limit=NUM,
        offset=NUM,
    ),
    tool(
        "sandbox_exec",
        "Execute shell in the shared isolated /work (Python 3.12). Use cat heredocs to write files. 25 seconds.",
        ("command",),
        command=STR,
    ),
    tool(
        "await_team",
        "Block until your assigned contributors finish, then read all your mail. Only for coordinator or leads. No polling needed.",
    ),
]


def roster(n, case=None):
    if not 2 <= n <= 100:
        raise ValueError("Team must contain 2–100 agents")
    if case and n < 4:
        raise ValueError("These exercises need at least four agents")
    names = "Atlas Nova Lyra Orion Sage Reed Iris Quinn Echo Finn".split()
    result = [
        dict(
            id="Atlas",
            role="Coordinator",
            parent=None,
            task=case.goal if case else "Integrate the team’s work",
        )
    ]
    for i in range(n - 1):
        col = i % 3
        row = i // 3
        lead = row == 0
        role = (
            ["Engineer", "Analyst", "Tester", "Reviewer"][min(3, row)]
            if case
            else ("Lead" if lead else "Contributor")
        )
        key = chr(97 + col)
        task = case.stages[col] if case else f"Workstream {col + 1}"
        if case:
            task = (
                [
                    f"Implement {key}.py",
                    f"Check edge cases for {key}.py",
                    f"Test {key}.py",
                    f"Review {key}.py",
                ][min(row, 3)]
                + " · "
                + task
            )
        result.append(
            dict(
                id=names[i + 1] if i + 1 < len(names) else f"Agent-{i + 2}",
                role=role,
                parent="Atlas" if lead else names[col + 1],
                task=task,
            )
        )
    return result


def assignment(agent, agents, case):
    name = agent["id"]
    members = [a["id"] for a in agents if a["parent"] == name]
    role = agent["role"]
    if not case:
        if not agent["parent"]:
            return f"Coordinate. Send concrete non-overlapping assignments to your leads {members} immediately. Use await_team before integrating, verifying and summarizing."
        return (
            f"Report to {agent['parent']}. Read inbox for your assignment (use wait_assignment once). "
            + (
                f"Immediately assign distinct subtasks to {members}, then do your own work and await_team before sending your report."
                if members
                else "Do the work and send findings to your lead."
            )
        )
    i = agents.index(agent)
    part = "abc"[(i - 1) % 3]
    if role == "Coordinator":
        return f"You own solve.py. Leads {members} own a,b,c respectively. Send them integration guidance in one group message, implement your file, call await_team once, run example, fix remaining issues, and report."
    if role == "Engineer":
        return f"You alone own {part}.py. Implement it. Your helpers are {members}. Call await_team once before testing your module with any test_{part}.py and addressing feedback. Send one final handoff to Atlas via send_message."
    if role == "Tester":
        return f"Write ONLY test_{part}.py with useful direct assertions for {part}.transform. Your lead {agent['parent']} runs it. Send them what to run via send_message. No waiting."
    return f"Identify a concrete edge case for stage {part}, suggest expected intermediate data to {agent['parent']} and a relevant neighboring lead ({'Lyra' if part != 'b' else 'Orion'}) via one group send_message. Focus on risk #{(i - 1) // 3}. Read-only, no waiting."


class Toolbox:
    def __init__(self, mail, env, emit):
        self.mail = mail
        self.env = env
        self.emit = emit
        self.calls = Counter()
        self.finished = {key: asyncio.Event() for key in mail.agents}
        self.slots = asyncio.Semaphore(12)

    async def __call__(self, name, tool, args):
        self.calls[name] += 1
        self.mail.last[name] = time.time()
        if self.calls[name] > 16:
            raise ValueError("Out of tool calls. Finish now.")
        if tool == "sandbox_exec":
            cmd = args["command"]
            call = self.calls[name]
            self.emit("command", name, text=cmd[:12000], call=call)
            try:
                async with self.slots:
                    r = await self.env.exec(cmd, cwd="/work", timeout_sec=25)
            except Exception as exc:
                self.emit("result", name, text=type(exc).__name__, code=-1, call=call)
                raise
            output = ((r.stdout or "") + (r.stderr or ""))[:5000]
            self.emit("result", name, text=output, code=r.return_code, call=call)
            return dict(output=output, exit_code=r.return_code)
        if tool == "await_team":
            children = [
                key for key, a in self.mail.agents.items() if a["parent"] == name
            ]
            self.emit("waiting", name, text=", ".join(children))
            await asyncio.gather(*(self.finished[k].wait() for k in children))
            args = {"ack": True, "unread": False}
            tool = "inbox"
        if tool == "wait_assignment":
            for _ in range(120):
                if self.mail.inbox(name):
                    break
                await asyncio.sleep(0.5)
            tool = "inbox"
        if tool not in ("list_agents", "send_message", "inbox", "list_messages"):
            raise ValueError("Unknown tool")
        value = getattr(self.mail, tool)(name, **args)
        if tool != "send_message":
            self.emit(
                "tool",
                name,
                text=tool,
                count=len(
                    value.get("agents", []) if isinstance(value, dict) else value
                ),
            )
        return value
