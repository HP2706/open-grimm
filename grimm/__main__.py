import argparse
import asyncio
import os

from .cases import CASES
from .engine import Run


async def main(args):
    for key in list(CASES) if args.case == "all" else [args.case]:
        run = Run(key, args.agents, args.task, args.provider)
        print(run.path, run.events[0]["title"], flush=True)
        status = await run.execute()
        print(status, run.failed, flush=True)
        if status == "failed":
            for event in run.events:
                if event["kind"] in ("failed", "error"):
                    print(event["text"])
            raise SystemExit(1)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    group = p.add_mutually_exclusive_group(required=True)
    group.add_argument("--case", choices=[*CASES, "all"])
    group.add_argument("--task")
    p.add_argument("--agents", type=int, default=10)
    p.add_argument("--provider", default=os.getenv("GRIMM_PROVIDER", "docker"))
    asyncio.run(main(p.parse_args()))
