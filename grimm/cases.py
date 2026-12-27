"""Small independent examples from the article. Only the first vector goes to agents."""

import json
from dataclasses import dataclass


@dataclass(frozen=True)
class Case:
    title: str
    goal: str
    stages: tuple[str, str, str]
    vectors: list

    def brief(self):
        sections = [
            self.goal,
            "Implement this Python 3.12 stdlib pipeline in /work. Each stage exposes transform(x) and returns the input for the next stage. Use JSON-compatible types.",
        ]
        sections.extend(
            f"{chr(97 + i)}.py — {desc}" for i, desc in enumerate(self.stages)
        )
        sections.append(
            "solve.py must read one JSON value from stdin, compose a → b → c, and print only the JSON result. Example input and expected output on separate lines:"
        )
        return "\n".join(
            sections + [json.dumps(x, ensure_ascii=False) for x in self.vectors[0]]
        )


CASES = {
    "deploy": Case(
        "Deploy latency",
        "Rank independent CI optimizations by actual wall time saved, accounting for parallel stages and mandatory gates. Times are integer seconds.",
        (
            "Input is a list of [phase, job, seconds, reducible_seconds]. Group parallel jobs into a dict phase → list of [job, seconds, reducible_seconds]. Clamp reducible_seconds into [0, seconds]. Job IDs are unique.",
            "Phases are serial. Each phase costs the maximum job time. Compute baseline and savings from reducing just ONE job at a time (others unchanged). Return [baseline, [[job,saved], ...]] including zeros. Empty input costs zero.",
            "Drop zero-savings jobs and sort by descending savings, ties by job ascending. Return {baseline: seconds, ranked: [[job,saved], ...]}.",
        ),
        [
            (
                [
                    [1, "build", 90, 40],
                    [1, "lint", 60, 20],
                    [2, "sleep", 60, 60],
                    [3, "gate", 10, 0],
                ],
                {"baseline": 160, "ranked": [["sleep", 60], ["build", 30]]},
            ),
            (
                [
                    [1, "a", 60, 60],
                    [1, "b", 60, 20],
                    [2, "z", 8, 80],
                    [3, "q", 12, 8],
                    [4, "x", 7, -1],
                ],
                {"baseline": 87, "ranked": [["q", 8], ["z", 8]]},
            ),
            ([], {"baseline": 0, "ranked": []}),
            (
                [[3, "d", 30, 10], [1, "a", 3, 1], [3, "b", 9, 2]],
                {"baseline": 33, "ranked": [["d", 10], ["a", 1]]},
            ),
        ],
    ),
    "shards": Case(
        "CI shard balancing",
        "Reshard tests and detect regressions without dropping coverage. Durations are positive integer seconds.",
        (
            "Input [k, baseline, rows] where k>0 and each row is [test_name,duration]. Collapse repeats using maximum duration and return [k,baseline,[[name,duration],...]] sorted by duration descending then name ascending.",
            "Use sorted rows as-is. Assign each to the least loaded of k shards, tie by lowest zero-based index. Return [baseline, [[seconds,[test_names_in_assignment_order]], ...]] in shard index order.",
            "Return {shards: array of test-name arrays, peak: max seconds, alert: boolean}. Alert iff peak is STRICTLY over 120% of baseline.",
        ),
        [
            (
                [2, 10, [["b", 4], ["a", 7], ["d", 2], ["c", 4], ["b", 6]]],
                {"shards": [["a", "d"], ["b", "c"]], "peak": 10, "alert": False},
            ),
            (
                [3, 5, [["z", 6], ["a", 6]]],
                {"shards": [["a"], ["z"], []], "peak": 6, "alert": False},
            ),
            (
                [1, 5, [["b", 4], ["a", 4], ["a", 3]]],
                {"shards": [["a", "b"]], "peak": 8, "alert": True},
            ),
            ([2, 0, []], {"shards": [[], []], "peak": 0, "alert": False}),
        ],
    ),
    "custody": Case(
        "Custody reconciliation",
        "Diagnose a change in a custodian CSV feed. Route real position breaks to engineering, ignoring formatting changes.",
        (
            "Input [oms,csv_text], oms maps symbol to signed integer shares. Parse comma CSV with either Symbol,Qty or Ticker,Shares headers (any order, optional BOM). Strip whitespace and thousands commas, convert (12) to -12. Return [oms,[[symbol,integer],...]].",
            "Normalize both sides' symbols (strip and uppercase), summing duplicate positions within each side. Return dict symbol → custody minus OMS over union, missing counts zero.",
            "Return sorted array of [symbol,delta,'engineering'] for nonzero deltas only, alphabetical.",
        ),
        [
            (
                [{"AAA": 1200, "BBB": 10}, 'Ticker,Shares\nAAA,"1,200"\nBBB,8\n'],
                [["BBB", -2, "engineering"]],
            ),
            (
                [{"x": -4, " Ab ": 3}, "\ufeffQty,Symbol\n(4),X\n2,Ab\n1, ab\n7,Y\n"],
                [["Y", 7, "engineering"]],
            ),
            (
                [{"AAA": 3, "CCC": 2}, "Symbol,Qty\nBBB,(13)\n"],
                [
                    ["AAA", -3, "engineering"],
                    ["BBB", -13, "engineering"],
                    ["CCC", -2, "engineering"],
                ],
            ),
            ([{}, "Symbol,Qty\n"], []),
        ],
    ),
    "ticker": Case(
        "Ticker disambiguation",
        "Annotate Japanese stock references and select source language for an internal reader or a coworker. Never rewrite share counts or account IDs.",
        (
            "Input [audience, text]. Split on whitespace. Return [audience, tokens] where a token matching exactly TSE: followed by four ASCII digits or four ASCII digits followed by .T becomes [original, digits]. Other tokens remain strings.",
            "Return [audience, array of strings] replacing recognized pairs with original + ' (' + company + ')'. Use 7974 Nintendo, 6758 Sony, 7203 Toyota. Preserve unknown original tokens and plain strings.",
            "Return {text: tokens joined by single spaces, language: 'ja' for 'self', 'en' for 'coworker'}.",
        ),
        [
            (
                ["self", "account 7974 TSE:7974 7974 shares"],
                {
                    "text": "account 7974 TSE:7974 (Nintendo) 7974 shares",
                    "language": "ja",
                },
            ),
            (
                ["coworker", "6758.T  7203.T 6758 0000.T"],
                {"text": "6758.T (Sony) 7203.T (Toyota) 6758 0000.T", "language": "en"},
            ),
            (
                ["self", "TSE:79740 id7974.T 7974.T! TSE:６７５８"],
                {"text": "TSE:79740 id7974.T 7974.T! TSE:６７５８", "language": "ja"},
            ),
            (["coworker", ""], {"text": "", "language": "en"}),
        ],
    ),
    "batch": Case(
        "Quick fix routing",
        "Batch small fixes in two-hour windows and route review to the most experienced maintainer for each subsystem. Never send real pull requests.",
        (
            "Input [history,fixes]. history is [[subsystem,owner,positive_commit_count],...]. Sum commits per owner per subsystem. Pick highest total, tie alphabetically first owner. Return [dict subsystem → owner, fixes].",
            "Fixes are [[id,subsystem,minute_since_midnight], ...]. Group by floor(minute/120)*120 and subsystem. Return [[window_start,subsystem,owner,sorted_ids], ...], default owner 'triage'.",
            "Sort by window start then subsystem ascending and return [[HH:MM,subsystem,owner,sorted_ids], ...] with zero-padded 24h time strings.",
        ),
        [
            (
                [
                    [["ops", "Bo", 2], ["ops", "Al", 3]],
                    [["z", "ops", 121], ["a", "ops", 239], ["f", "web", 20]],
                ],
                [["00:00", "web", "triage", ["f"]], ["02:00", "ops", "Al", ["a", "z"]]],
            ),
            (
                [
                    [["a", "Z", 2], ["a", "A", 4], ["a", "Z", 2]],
                    [["f", "b", 120], ["y", "a", 120], ["a", "a", 119]],
                ],
                [
                    ["00:00", "a", "A", ["a"]],
                    ["02:00", "a", "A", ["y"]],
                    ["02:00", "b", "triage", ["f"]],
                ],
            ),
            (
                [[["a", "Z", 3], ["a", "A", 4], ["a", "Z", 2]], [["x", "a", 1439]]],
                [["22:00", "a", "Z", ["x"]]],
            ),
            ([[], []], []),
        ],
    ),
}
