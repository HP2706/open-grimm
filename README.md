# Open Grimm

Open Grimm runs teams of Codex agents in a shared Harbor sandbox. Follow messages on a live graph, zoom in on an agent to inspect its work, send guidance, or replay the whole run.

**[Download the interactive replay](https://github.com/HP2706/open-grimm/releases/download/v0.1.0/open-grimm.html)** · [90-second video](https://github.com/HP2706/open-grimm/releases/download/v0.1.0/open-grimm.mp4) · [Run logs](https://github.com/HP2706/open-grimm/releases/download/v0.1.0/open-grimm-logs.zip) · [Results](docs/validation.md)

Open the downloaded HTML file in a browser to explore five recorded tasks with ten GPT 6.2 Sol agents each. The replay works offline and makes no model calls.

This is an independent open-source replication of Situational Awareness’s Grimm workflow, described by Patrick McKenzie in [Multiagent coding is the future](https://www.kalzumeus.com/2026/11/25/multiagent-coding-is-the-future/). The project has no affiliation with the firm and uses none of its internal code, prompts, infrastructure or data.

![Open Grimm displaying the ten-agent quick fix routing run](docs/graph.png)

## Replay the five runs

Use Python 3.12+, uv, Node 22.12+ and npm. The recordings work without Docker, Codex or a cloud account.

```sh
make install
make replay
```

Open [localhost on port 3030](http://127.0.0.1:3030). To make a self-contained HTML replay, run `make export` and open `web/dist/open-grimm.html`. This export includes only the five checked-in examples.

- Switch runs with the title menu. Drag the graph to pan, scroll to zoom, and double-click an agent to center it. **Agents** searches names, roles and tasks.
- Select a node to open its assignment, messages, responses and expandable commands. Click a numbered connection for the pair’s conversation. Solid links show active reporting relationships. Dashed links show other contacts or a reporting relationship with no traffic. Thickness reflects message volume. A broadcast is a single log event and appears on each recipient’s link.
- Scrub the timeline or use the event buttons and playback speed control. Purple bars mark messages. Markers travel along links for 1.6 seconds during replay. This animation shows direction and does not measure network latency.
- **Run details** shows the prompt, token usage, outputs, checks and saved source files at the current playhead. The status badge opens the final report. **Export log** downloads the JSONL stream.

## Run agents

Live mode requires a trusted local machine, a signed-in Codex CLI with access to `gpt-6.2-sol`, and Docker with Compose or another configured Harbor provider. Tested with Codex CLI 0.172.0-alpha.2 and Harbor 0.31.0. The CLI must support the app-server v2 experimental dynamic tool format. Model fallback is disabled.

```sh
make live
```

**New run** accepts a custom prompt and 2–100 agents. The five exercises require at least four. Ten is the default. Select an active agent to send a message through `turn/steer`. Return to the live edge before steering. Stop a run from its status button. The monitor permits one live job at a time. It starts an app-server over stdio for that job and closes it on exit.

For an existing, dedicated local app-server, disable its host integrations and use the loopback WebSocket transport. Both processes must see the same working directory. Keep the server private.

```sh
codex app-server --listen ws://127.0.0.1:3947 --disable shell_tool --disable apps --disable plugins --disable multi_agent --disable multi_agent_v2
# In a second terminal
GRIMM_CODEX_URL=ws://127.0.0.1:3947 make live
```

A foreground CLI coordinator is also available. Each invocation below spends tokens. Reopen the replay server after the command finishes to inspect its log.

```sh
uv run python -m grimm --task "Build a CSV summarizer and test it" --agents 10
uv run python -m grimm --case deploy --agents 10
```

If your organization supplies a login wrapper, prefix the coordinator or live server with that wrapper. For example, after building the UI, run `GRIMM_LIVE=1 "$LAUNCHER" -- "$PWD/.venv/bin/uvicorn" grimm.api:app --host 127.0.0.1 --port 3030`. Keep that command in the foreground.

### Work on a project

Set `GRIMM_SOURCE` to a separate, reviewed source directory for custom tasks. A snapshot of up to 100 MiB and 10,000 files goes into `/work`. Hidden files, links, dependency folders and some key extensions are skipped. This filter cannot identify every secret. Only select files safe to send to the provider and model. Set `GRIMM_INSTRUCTIONS` to a plain text file to include standing team instructions. Neither setting affects the recorded exercises.

The operator’s original project is left untouched. Custom results land in `runs/<id>/output/`. The inspector previews up to 30 small text files. Set `GRIMM_RUNS` to relocate personal logs. Review all generated code and outputs before using them.

### Harbor environments

The server calls Harbor’s [EnvironmentFactory](https://github.com/laude-institute/harbor/blob/main/src/harbor/environments/factory.py) directly. It accepts a built-in provider name, an import path to a `BaseEnvironment` subclass, or Harbor’s trial `EnvironmentConfig` JSON. `GRIMM_TASK_ENV` accepts Harbor’s task `EnvironmentConfig` JSON. See [the adapter](grimm/sandbox.py). Configure trusted server-side settings only.

```sh
GRIMM_PROVIDER=docker make live
GRIMM_PROVIDER='{"type":"docker","override_cpus":2,"override_memory_mb":2048}' make live
GRIMM_PROVIDER='my_package.provider:MyEnvironment' make live
```

Install any required Harbor provider extras and configure their credentials on the coordinator. Cloud providers may incur charges. The selected provider must support the requested network policy, Linux, a writable `/work`, Python 3.12 and Harbor’s command and transfer APIs. The default task uses `python:3.12-slim`, 2 CPUs, 1,536 MiB and no network. For Docker, a static Compose override removes networking and startup verifies that only loopback exists. Other providers receive the resolved Harbor network policy. Only Docker was validated end to end.

### Messaging and UI integrations

Set `GRIMM_HP_STACK` to a local HP Stack checkout to use its agent-messaging implementation for registrations, sending, inbox receipts and history. The directory uses this run’s roster. Agents get `list_agents`, `send_message`, `inbox` and `list_messages`. Workspace and sender identity are bound by the coordinator. A recipient can be a single ID, a deduplicated group, or the string `all`. One turn per agent keeps wake requests disabled. The public fallback uses the same four tool names and stores messages in the run log.

The React graph uses a resize-aware Figure primitive. The command inspector accepts the ui-lib CursorToolOutput interface. To use the original component locally, run `GRIMM_UI_LIB=/path/to/ui-lib make replay`. The default renderer and pixel portraits are original. No private checkout or assets are required in the public build.

## Evidence and limits

[Validation report](docs/validation.md) · [Raw metrics](docs/metrics.json) · [JSONL recordings](examples/) · [Architecture and API](docs/architecture.md)

The five runs used 10 concurrent Sol threads each. A local WebSocket protocol test covers 100 overlapping threads and a browser test covers 100 nodes. Actual 50–100 agent inference throughput, model quotas and cloud provider capacity are unmeasured.

This is single-operator software. Keep both services on loopback. Personal logs can contain prompts, user messages, code and command output. Do not expose the server, point it at production systems or add unreviewed logs to the public examples.

## Development

```sh
make check
make export
# Keep make replay running in another terminal. Use a clean run store.
cd web
npx playwright install chromium ffmpeg
GRIMM_ARCHIVE="$PWD/dist/open-grimm.html" npm test
npm run record
```

Set `CHROMIUM` to use an installed Chromium binary. The optional recording script also uses system FFmpeg with libass and ffprobe. It replays examples and never submits a new job.

[MIT](LICENSE) · [Bundled notices](THIRD_PARTY.txt)
