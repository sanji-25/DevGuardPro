import json
import os
import shutil
import tempfile
import unittest
import xml.etree.ElementTree as ET
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import api
import guard
from storefront import local_app


def request(checks=None, **overrides):
    return dict(
        {
            "name": "Health",
            "method": "GET",
            "path": "/health",
            "status": 200,
            "limitMs": 2000,
            "checks": checks or [],
        },
        **overrides,
    )


def suite(test):
    return {"name": "Example", "baseUrl": "https://example.invalid/v1", "tests": [test]}


def run(history=None, **kwargs):
    args = SimpleNamespace(
        **{
            "target": None,
            "base_url": None,
            "allow_post": False,
            "broken": False,
            "token_env": None,
            "failed_only": False,
            "engine": "python",
            "junit": None,
            **kwargs,
        }
    )
    with redirect_stdout(StringIO()):
        return api.run_api(args, guard.execute, lambda: history or [])


class TestAPI(unittest.TestCase):
    def test_sample_export_retains_project_and_version(self):
        with tempfile.TemporaryDirectory() as directory:
            source = suite(request([{"path": "shipping", "op": "eq", "value": 0}],
                                   path="/shipping?subtotal=500"))
            source.update(project="Campus", service="sample", variant="v1")
            path = Path(directory) / "custom.json"
            path.write_text(json.dumps(source))
            record = run(target=path)
            self.assertTrue(record["sample"])
            self.assertFalse(record["bundled"])
            self.assertEqual(("Campus", "v1", 1),
                             (record["project"], record["variant"], record["failed"]))
            self.assertEqual("40", record["items"][0]["checks"][-1]["actual"])

    def test_http_contract(self):
        with local_app() as base:
            test = request(
                [
                    {"path": "items.0.price", "op": "gte", "value": 500},
                    {"path": "items.0.id", "op": "type", "value": "integer"},
                    {"path": "items.0.name", "op": "contains", "value": "tote"},
                    {"path": "items.1", "op": "exists"},
                ],
                path="/products",
            )
            result, _ = api.evaluate(test, api.request(base, test))
            self.assertTrue(result["ok"])
            self.assertEqual(6, len(result["checks"]))

    def test_bad_boundary_and_retry(self):
        first = run(broken=True)
        self.assertEqual((9, 1), (first["passed"], first["failed"]))
        bad = next(i for i in first["items"] if not i["ok"])
        self.assertEqual(200, bad["status"])
        self.assertEqual("40", bad["checks"][2]["actual"])
        second = run([first], failed_only=True)
        self.assertEqual((1, 0), (second["passed"], second["failed"]))
        self.assertEqual(bad["name"], second["items"][0]["name"])

    def test_retry_requires_prior_full_run(self):
        with self.assertRaises(ValueError):
            run(failed_only=True)

    def test_post_opt_in(self):
        with patch("api.request") as send, self.assertRaises(ValueError):
            run(target=api.ROOT / "storefront.json")
        send.assert_not_called()

    def test_no_token_over_plain_http(self):
        with patch.dict(os.environ, {"DG_TEST_TOKEN": "fake"}), self.assertRaises(ValueError):
            run(base_url="http://example.invalid/api", token_env="DG_TEST_TOKEN", allow_post=True)

    def test_redirect_and_target_validation(self):
        for path in [
            "https://example.invalid",
            "//example.invalid",
            "/a/../b",
            "/a#fragment",
            "/a\\b",
        ]:
            with self.subTest(path=path), self.assertRaises(ValueError):
                api.validate(suite(request(path=path)))
        for url in [
            "ftp://example.invalid",
            "https://person@example.invalid",
            "https://example.invalid?x=1",
        ]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                api.valid_base(url)

    def test_validation(self):
        for item in [
            request(method="DELETE"),
            request(method="POST"),
            request(status=True),
            request(limitMs=-1),
            request([{"op": "unknown"}]),
            request([{"op": "gte", "value": "1"}]),
            request([{"op": "eq"}]),
        ]:
            with self.subTest(item=item), self.assertRaises(ValueError):
                api.validate(suite(item))

    def test_bad_json_and_field_absence(self):
        test = request([{"op": "exists", "path": "value"}])
        for doc in ("", "not JSON", "{}", "[]", '{"value":NaN}'):
            result, _ = api.evaluate(test, (200, 500, doc, ""))
            self.assertFalse(result["ok"])
        result, _ = api.evaluate(test, (200, 500, '{"value":null}', ""))
        self.assertTrue(result["ok"])

    def test_boolean_and_number_are_distinct(self):
        for op, a, b, ok in [
            ("eq", True, 1, False),
            ("eq", 1, True, False),
            ("eq", False, 0, False),
            ("lte", 1.25, 1.25, True),
            ("type", 1.25, "integer", False),
            ("type", 1, "number", True),
            ("exists", None, None, True),
            ("eq", None, None, True),
            ("text", "<h1>Books</h1>", "Books", True),
        ]:
            self.assertEqual(ok, api.match(op, a, b)[0])

    def test_redaction(self):
        test = request(
            [{"path": "apiKey", "op": "eq", "value": "private"}],
            path="/thing?token=1234&key=private",
        )
        result, _ = api.evaluate(test, (200, 500, '{"apiKey":"private"}', ""))
        self.assertTrue(result["ok"])
        self.assertNotIn("private", json.dumps(result))
        self.assertNotIn("1234", json.dumps(result))

    def test_time_limit(self):
        for us, ok in [(1000, True), (1001, False)]:
            result, _ = api.evaluate(request(limitMs=1), (200, us, "", ""))
            self.assertEqual(ok, result["ok"])

    def test_network_error_fails(self):
        result, _ = api.evaluate(request(), (None, 500, "", "No connection"))
        self.assertFalse(result["ok"])
        self.assertIn("No connection", result["detail"])

    def test_junit(self):
        with tempfile.TemporaryDirectory() as d:
            xml = Path(d) / "report.xml"
            run(broken=True, junit=xml)
            root = ET.parse(xml).getroot()
            self.assertEqual("10", root.get("tests"))
            self.assertEqual(1, len(root.findall("testcase/failure")))

    @unittest.skipUnless(shutil.which("blood"), "Blood unavailable")
    def test_blood_and_http(self):
        self.assertEqual(10, run(engine="blood")["passed"])


if __name__ == "__main__":
    unittest.main()
