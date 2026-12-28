import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import comparison
from storefront import local_app
from test_api import run


def record(**cases):
    return {"mode": "test", "items": [{"name": k, "ok": v} for k, v in cases.items()]}


class TestComparison(unittest.TestCase):
    def test_reordering_and_all_transitions(self):
        before = record(a=True, b=False, c=False, d=True)
        after = record(c=False, d=True, b=True, a=False)
        self.assertEqual(
            comparison.compare(before, after),
            {"regressions": ["a"], "fixed": ["b"], "still_failing": ["c"], "still_passing": ["d"]},
        )

    def test_rejects_partial_duplicate_and_incomplete_runs(self):
        first = record(shipping=True)
        for other in [
            None, {}, record(discount=True), record(shipping="yes"),
            dict(first, partial=True), dict(first, items=first["items"] * 2),
        ]:
            with self.subTest(other=other), self.assertRaises(ValueError):
                comparison.compare(first, other)

    def test_api_suite_and_endpoint_identity(self):
        first = run()
        for other in [
            dict(first, name="Other suite"),
            dict(first, project="Other project"),
            dict(first, sample=False, targetId="live"),
            dict(first, items=[dict(first["items"][0], path="/other")] + first["items"][1:]),
        ]:
            with self.assertRaises(ValueError):
                comparison.compare(first, other)

    def test_one_host_with_different_base_paths(self):
        with local_app() as base:
            first = run(base_url=base + "/v1", allow_post=True)
            after = run(base_url=base + "/v2", allow_post=True)
            self.assertEqual(first["target"], after["target"])
            self.assertNotEqual(first["targetId"], after["targetId"])
            with self.assertRaises(ValueError):
                comparison.compare(first, after)
            with self.assertRaises(ValueError):
                run([first], base_url=base + "/v2", allow_post=True, failed_only=True)

    def test_cli_exit_codes_and_json(self):
        with tempfile.TemporaryDirectory() as directory:
            def write(name, data):
                path = Path(directory) / (name + ".json")
                path.write_text(json.dumps(data))
                return str(path)

            good = write("good", record(shipping=True))
            bad = write("bad", record(shipping=False))
            incompatible = write("other", record(points=True))
            for a, b, code, group in [
                (good, bad, 1, "regressions"), (bad, good, 0, "fixed"),
                (bad, bad, 0, "still_failing"), (good, incompatible, 2, None),
            ]:
                result = subprocess.run(
                    [sys.executable, str(Path(__file__).with_name("guard.py")), "compare", a, b, "--json"],
                    text=True, capture_output=True,
                )
                self.assertEqual(result.returncode, code, result.stderr)
                if group:
                    self.assertEqual(json.loads(result.stdout)[group], ["shipping"])
                else:
                    self.assertIn("test list differs", result.stderr)


if __name__ == "__main__":
    unittest.main()
