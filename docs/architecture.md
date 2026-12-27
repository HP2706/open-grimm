# Architecture and API

A FastAPI process owns at most one live run. One Codex app-server connection multiplexes an ephemeral thread per worker. The coordinator opens every thread before releasing a start barrier. The default 240-second turn watchdog includes time spent waiting for a teammate. Agents are asked to stay within 12 tool calls. The dispatcher refuses calls beyond 16. At most 12 shell commands run at once. Neither limit is a hard monetary or token cap.

For custom work Atlas delegates to at most three leads. Each lead receives a list of its contributors, can send assignments and waits for their turns to finish. A worker can check mail with inbox or wait for an initial assignment for up to 60 seconds. The await_team operation waits only for direct reports, with no cycle between management levels. The five exercises give each role a concrete assignment up front. Agents share a filesystem and can overwrite one another’s changes. Explicit file ownership is a coordination convention.

The app-server transport in grimm/codex.py handles JSON-RPC requests, tool callbacks, turn results, steering, interruption and token notifications. Dynamic tool requests use the server-provided thread ID to identify the sender. The mailbox never accepts a caller-selected sender. Operator messages target one active turn with its expected turn ID. No additional inference turn is started by a message. The coordinator unsubscribes its threads and stops a server it started itself. A caller-owned WebSocket server stays running.

The devbox is one Harbor BaseEnvironment per run, created with EnvironmentFactory.create_environment_from_config. The coordinator’s model profile is outside the sandbox. Model-generated shell text is passed to the environment’s exec method. Operators choose the provider on the server. Arbitrary classes or host paths cannot be supplied by the browser. The agent workspace and the verifier share a devbox, so use a separate trusted verifier for adversarial benchmarks.

## Local HTTP surface

| Method | Route | Response or action |
| --- | --- | --- |
| GET | /api/runs | Saved and active run metadata, case names, provider and live availability |
| GET | /api/runs/{id}/log | Downloadable newline-delimited JSON |
| GET | /api/runs/{id}/events | Server-sent events, resumable via Last-Event-ID |
| POST | /api/runs | Start a task and return its ID |
| POST | /api/runs/{id}/message | Steer the active turn for an agent |
| POST | /api/runs/{id}/stop | Request interruption and sandbox cleanup |

Writes require GRIMM_LIVE=1, JSON, the X-Grimm header set to 1 and a same-origin request when Origin is present. This is a local-use guard. It provides no multi-user authentication. Run a single Uvicorn worker. A second simultaneous job receives HTTP 409.

The create endpoint accepts either a custom task or a named exercise and a team size.

```json
{"task":"Create a CSV validator and a test suite","agents":10}
```

```json
{"case":"custody","agents":10}
```

The operator message endpoint accepts an agent ID and text.

```json
{"agent":"Atlas","text":"Include the validation command in your handoff."}
```

## Recording format

Each complete line in events.jsonl has a zero-based seq, monotonic elapsed ms, kind and optional agent. The first row contains the roster, model, task, provider and UTC creation time. The remaining rows include turn state, commands, results, agent responses, message IDs and recipients, token counters, checks and files. The final row carries passed, failed, completed or cancelled. A saved log without a final row is treated as interrupted after restart. Saved runs can be inspected but cannot resume their ephemeral model threads.

Agent responses are capped at 16,000 characters, command previews at 12,000 and combined stdout and stderr at 5,000. Exercise file snapshots keep the first 24,000 bytes of each named source file. Custom projects retain the downloaded workspace separately. Logs are operational traces, not raw server traffic. They omit hidden reasoning and credentials are never requested by the UI. Treat all generated files, text and logs as untrusted.
