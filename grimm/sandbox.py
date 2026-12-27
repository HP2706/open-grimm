"""One Harbor environment shared by the team. No agent commands run on the host."""

import os
from contextlib import asynccontextmanager
from pathlib import Path

from harbor.environments.factory import EnvironmentFactory
from harbor.models.task.config import EnvironmentConfig
from harbor.models.trial.config import EnvironmentConfig as Provider
from harbor.models.trial.paths import TrialPaths


def provider_config(name):
    if name.startswith("{"):
        return Provider.model_validate_json(name)
    return Provider(import_path=name) if ":" in name else Provider(type=name)


def create(root: Path, provider: Provider):
    root = root.resolve()
    paths = TrialPaths(root / "trial")
    paths.mkdir()
    context = root / "environment"
    context.mkdir(exist_ok=True)
    (context / "Dockerfile").write_text("FROM python:3.12-slim\nWORKDIR /work\n")
    task = EnvironmentConfig.model_validate_json(
        os.getenv(
            "GRIMM_TASK_ENV",
            '{"docker_image":"python:3.12-slim","network_mode":"no-network","cpus":2,"memory_mb":1536}',
        )
    )
    policy = task.resolve_baseline()
    if (
        provider.type == "docker"
        and not provider.import_path
        and task.network_mode == "no-network"
    ):
        # Static network namespace, no privileged egress sidecar needed.
        path = context / "offline.yaml"
        path.write_text("services:\n  main:\n    network_mode: none\n")
        provider = provider.model_copy(
            update={
                "extra_docker_compose": [*(provider.extra_docker_compose or []), path]
            }
        )
        policy = None
    return EnvironmentFactory.create_environment_from_config(
        config=provider,
        environment_dir=context,
        environment_name="open-grimm",
        session_id=root.name,
        trial_paths=paths,
        task_env_config=task,
        network_policy=policy,
    )


@asynccontextmanager
async def devbox(root, provider):
    env = create(root, provider)
    try:
        await env.start(force_build=provider.force_build)
        r = await env.exec("mkdir -p /work && python3 --version", timeout_sec=20)
        if r.return_code:
            raise RuntimeError(r.stderr or r.stdout)
        if (
            provider.type == "docker"
            and not provider.import_path
            and env.task_env_config.network_mode == "no-network"
        ):
            check = await env.exec('test "$(ls /sys/class/net)" = lo', timeout_sec=10)
            if check.return_code:
                raise RuntimeError("Docker isolation check failed")
        yield env
    finally:
        await env.stop(delete=provider.delete)
