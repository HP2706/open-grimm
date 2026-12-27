"""Re-validate saved outputs without running a model or executing agent code."""

import json
from types import SimpleNamespace

import pytest

from grimm.api import SAMPLES
from grimm.cases import CASES
from grimm.codex import MODEL
from grimm.engine import read_log, verify

LOGS = [read_log(p) for p in SAMPLES.glob("og-*/events.jsonl")]


@pytest.mark.parametrize("key", CASES)
def test_recording(key):
    (log,) = [rows for rows in LOGS if rows[0]["case"] == key]
    assert [row["seq"] for row in log] == list(range(len(log)))
    assert log[-1]["status"] == "passed"

    def kind(k):
        return [r for r in log if r["kind"] == k]

    assert kind("environment")[0]["text"] == "HP Stack"
    assert {e["model"] for e in kind("ready")} == {MODEL}
    assert len({e["agent"] for e in kind("started")}) == len(kind("done")) == 10
    assert max(e["ms"] for e in kind("started")) < min(e["ms"] for e in kind("done"))
    assert len(kind("message")) > 0
    assert {"a.py", "b.py", "c.py", "solve.py"} <= {e["text"] for e in kind("file")}
    for row, (value, expected) in zip(kind("check"), CASES[key].vectors, strict=True):
        assert row["input"] == value
        assert row["passed"] and verify(
            SimpleNamespace(stdout=row["output"], return_code=0), expected
        )
        assert not verify(
            SimpleNamespace(stdout=json.dumps(expected), return_code=1), expected
        )
