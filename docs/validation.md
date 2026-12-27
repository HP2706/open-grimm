# Five runs with GPT 6.2 Sol

The experiment asks whether ten concurrent Codex agents can implement a small, testable pipeline together inside one Harbor Docker environment. It uses synthetic data. Each scenario is adapted from [Patrick McKenzie’s account of Grimm](https://www.kalzumeus.com/2026/11/25/multiagent-coding-is-the-future/). The original deployment work involved a production system. The other examples include suggested workflows and a hypothetical operations incident.

| Recording | What the program did | Checks | All ten active | Elapsed | Mail records | Commands |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Deploy latency](../examples/og-4fe326032dad/events.jsonl) | Rank optimizations by time saved on parallel and serial stages | 4/4 | 8.51 s | 52.58 s | 15 | 16 |
| [CI shard balancing](../examples/og-f08ae31d4800/events.jsonl) | Redistribute tests by runtime and flag regressions above 120% | 4/4 | 7.91 s | 61.53 s | 14 | 16 |
| [Custody reconciliation](../examples/og-7003814306a4/events.jsonl) | Read a changed CSV format, aggregate positions and identify real mismatches | 4/4 | 7.25 s | 58.24 s | 15 | 17 |
| [Ticker disambiguation](../examples/og-0ca8670a7ef1/events.jsonl) | Distinguish explicit stock symbols from account numbers and choose a language | 4/4 | 8.00 s | 62.10 s | 14 | 20 |
| [Quick fix routing](../examples/og-0e91ca2e5b54/events.jsonl) | Group fixes in two-hour windows and assign a reviewer from commit history | 4/4 | 9.76 s | 53.48 s | 15 | 14 |

**20 of 20 checks passed.** Fifty model turns ran across five sequential jobs, with one run per task. The total measured job time was 287.928 seconds. Ten overlapping turns means that all ten starts preceded the first completion. The interval includes tool calls and waiting. It does not measure simultaneous GPU execution. Mail counted 50 unique send IDs and 73 journal records. Group sends produce one record per recipient. There was one broadcast.

App-server reported 3,459,897 input tokens, including 2,820,105 cached input tokens, and 18,325 output tokens. These totals use the last cumulative usage event per agent. No cost is inferred from token counts. The first run used the default Codex base prompt. The subsequent runs used a shorter role prompt. The task wording now explains explicitly that the remote devbox is writable. The recorded prompts are in each log.

## Method

The coordinator integrated three modules. Three engineers implemented them, three analysts identified edge cases, and three testers wrote assertions. Every worker received the shared interface contract, a file or review assignment, and one input/output example. Each team used the HP Stack mailbox and a separate offline Docker container. The saved account was used only by the coordinator’s Codex app-server.

After the agent turns ended, the coordinator ran the team’s program against the example and three further inputs. A check required a zero exit status, parseable JSON and agreement with the expected result held on the host. See [the full task definitions](../grimm/cases.py). The additional inputs are public in this repository. They were withheld from the agents’ task prompts.

In the shard run, two testers sent assertions as messages instead of saving test_a.py and test_b.py. In the ticker run one did the same for test_b.py. They reported confusing the read-only host with the writable container. All five programs contained the implementation files. The check count measures program outputs. It does not grade each agent’s compliance with its individual assignment. Some shell probes also failed before agents recovered.

No real trades, company data, deployments or pull requests were involved. This sample cannot establish an 80% production latency reduction, statistical reliability or an advantage over a single agent. The ticker task tests explicit patterns, not arbitrary financial language.

## Additional engineering checks

The live runs used stdio with Codex CLI 0.172.0-alpha.2 and Harbor 0.31.0. A separate local WebSocket handshake established a Sol thread without requesting inference. A Docker transfer check verified upload and download. A local app-server test double exercised 100 overlapping threads, 100 dynamic tool requests and operator steering. Browser checks exercised saved runs, narrow screens, the offline archive, 100-node navigation, playback, links and files. Only the five jobs above used inference. No provider other than Docker was exercised end to end.

[Per-run metrics](metrics.json) · [Replay assertions](../tests/test_replays.py) · [Runtime checks](../tests/test_runtime.py)
