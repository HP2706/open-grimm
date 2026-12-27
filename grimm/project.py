"""Optional operator-controlled source for custom tasks, isolated from eval inputs."""

import asyncio
import os
import shutil
import tempfile
from pathlib import Path


def snapshot(source, target):
    # Refuse symlinks, hidden paths and common local credentials. Operators are
    # responsible for only selecting a directory safe for the model/provider.
    count = size = 0
    for folder, dirs, files in os.walk(source):
        base = Path(folder)
        dirs[:] = [
            d
            for d in dirs
            if not d.startswith(".")
            and d not in ("node_modules", "__pycache__")
            and not (base / d).is_symlink()
        ]
        for filename in files:
            path = base / filename
            if (
                filename.startswith(".")
                or path.suffix.lower() in (".key", ".pem", ".p12")
                or path.is_symlink()
                or not path.is_file()
            ):
                continue
            size += path.stat().st_size
            count += 1
            if size > 100 * 1024 * 1024 or count > 10000:
                raise ValueError(
                    "Select a smaller project (up to 100 MiB or 10,000 files)"
                )
            dest = target / path.relative_to(source)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, dest)
            dest.chmod(0o755 if os.access(path, os.X_OK) else 0o644)
    return count


async def seed(env, root, emit):
    source = os.getenv("GRIMM_SOURCE")
    if not source:
        return
    src = Path(source).resolve(strict=True)
    if not src.is_dir() or root.is_relative_to(src):
        raise ValueError(
            "GRIMM_SOURCE must be a separate directory outside the run store"
        )
    with tempfile.TemporaryDirectory(dir=root) as temp:
        count = await asyncio.to_thread(snapshot, src, Path(temp))
        await env.upload_dir(Path(temp), "/work")
    emit("project", text=f"Uploaded {count} project file(s)")
