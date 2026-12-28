import hashlib
import http.client
import json
import math
import os
import re
import socket
import time
import xml.etree.ElementTree as ET
from contextlib import nullcontext
from pathlib import Path
from urllib.parse import quote, urlsplit

from storefront import local_app

ROOT = Path(__file__).resolve().parent
MISSING = object()
OPS = {"eq", "gte", "lte", "exists", "type", "contains", "text"}
TYPES = {"object", "array", "string", "number", "integer", "boolean", "null"}
SECRET = re.compile(r"token|password|session|authorization|api.?key|secret|cookie|credential", re.I)
MAX_BYTES = 1024 * 1024


def number(x):
    return type(x) in (int, float) and abs(x) <= 9007199254740991 and math.isfinite(x)


def json_type(x):
    if x is MISSING:
        return "missing"
    if type(x) in (int, float):
        return "number"
    return {str: "string", dict: "object", list: "array", bool: "boolean", type(None): "null"}[
        type(x)
    ]


def valid_base(url):
    if not isinstance(url, str) or re.search(r"[\s\\?#\x00-\x1f]", url):
        raise ValueError("Use an HTTP(S) base URL without a query, credentials or fragment.")
    parsed = urlsplit(url)
    if (
        parsed.scheme not in ("http", "https")
        or not parsed.hostname
        or parsed.username is not None
        or parsed.port == 0
        or "@" in parsed.netloc
    ):
        raise ValueError("Invalid API base URL.")
    return parsed


def validate(suite):
    if (
        not isinstance(suite, dict)
        or not isinstance(suite.get("name"), str)
        or not suite["name"].strip()
    ):
        raise ValueError("A suite name is required.")
    valid_base(suite.get("baseUrl"))
    if not isinstance(suite.get("tests"), list) or not 1 <= len(suite["tests"]) <= 75:
        raise ValueError("A suite must contain 1–75 requests.")
    names = set()
    for i, t in enumerate(suite["tests"], 1):
        bad = f"Invalid request {i}. "
        if (
            not isinstance(t, dict)
            or not isinstance(t.get("name"), str)
            or not t["name"].strip()
            or t["name"] in names
        ):
            raise ValueError(bad + "Use unique, nonempty names.")
        names.add(t["name"])
        path = t.get("path")
        if (
            not isinstance(path, str)
            or not path.startswith("/")
            or path.startswith("//")
            or re.search(r"[\s\\#\x00-\x1f]", path)
            or re.search(r"(?:^|/)(?:\.|%2e){1,2}(?:/|$)", path.split("?")[0], re.I)
        ):
            raise ValueError(bad + "Use a relative endpoint starting with /.")
        if t.get("method") not in ("GET", "POST"):
            raise ValueError(bad + "Use GET or POST.")
        if t["method"] == "POST":
            if "body" not in t or len(json.dumps(t["body"], allow_nan=False).encode()) > 65536:
                raise ValueError(bad + "Supply a JSON body up to 64 KiB.")
        if type(t.get("status")) is not int or not 100 <= t["status"] <= 599:
            raise ValueError(bad + "Invalid HTTP status.")
        if type(t.get("limitMs")) is not int or not 1 <= t["limitMs"] <= 30000:
            raise ValueError(bad + "Response budget must be 1–30000 ms.")
        checks = t.get("checks", [])
        if not isinstance(checks, list) or len(checks) > 20:
            raise ValueError(bad + "Use up to 20 assertions.")
        for c in checks:
            if (
                not isinstance(c, dict)
                or not isinstance(c.get("path", ""), str)
                or c.get("op") not in OPS
            ):
                raise ValueError(bad + "Unknown assertion.")
            op, v = c["op"], c.get("value", MISSING)
            if op == "exists":
                continue
            if (
                v is MISSING
                or type(v) in (list, dict)
                or (type(v) in (int, float) and not number(v))
                or (isinstance(v, str) and len(v) > 1024)
                or (op == "type" and v not in TYPES)
                or (op in ("gte", "lte") and not number(v))
                or (op in ("contains", "text") and (not isinstance(v, str) or not v))
            ):
                raise ValueError(bad + "Invalid assertion value.")
    return suite


def request(base, t, token=None):
    url = valid_base(base)
    if token and url.scheme != "https" and url.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise ValueError("A bearer token requires HTTPS outside localhost.")
    conn_type = http.client.HTTPSConnection if url.scheme == "https" else http.client.HTTPConnection
    conn = conn_type(url.hostname, url.port, timeout=30)
    headers = {"Accept": "application/json, text/plain, */*", "User-Agent": "DevGuardPro/0.3"}
    if token:
        headers["Authorization"] = "Bearer " + token
    payload = None
    if t["method"] == "POST":
        headers["Content-Type"] = "application/json"
        payload = json.dumps(t["body"], allow_nan=False).encode()
    target = quote(url.path.rstrip("/") + t["path"], safe="/%?&=:+;,@$!-._~*'()")
    start = time.monotonic_ns()
    status, text, error = None, "", ""
    try:
        conn.request(t["method"], target, payload, headers)
        response = conn.getresponse()
        status = response.status
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            error = "Response exceeds 1 MiB."
        elif response.length and response.length > 0:
            error = "Incomplete response."
        else:
            text = raw.decode("utf-8-sig", errors="replace")
    except (socket.timeout, TimeoutError):
        error = "Request timed out."
    except (OSError, http.client.HTTPException, UnicodeError):
        error = "Connection failed. Check the server, address and TLS certificate."
    finally:
        conn.close()
    return status, (time.monotonic_ns() - start + 999) // 1000, text, error


def field(obj, path):
    if not path:
        return obj
    for part in path.split("."):
        if (
            isinstance(obj, list)
            and re.fullmatch(r"0|[1-9][0-9]{0,8}", part)
            and int(part) < len(obj)
        ):
            obj = obj[int(part)]
        elif isinstance(obj, dict) and part in obj:
            obj = obj[part]
        else:
            return MISSING
    return obj


def invalid_constant(value):
    raise ValueError("Invalid JSON number")


def display(value):
    if value is MISSING:
        return "missing"
    if type(value) in (dict, list):
        return json_type(value)
    return json.dumps(value, ensure_ascii=False)[:128]


def encoded(s):
    return '"' + "".join(f"z{ord(ch):06x}" for ch in s) + '"'


def literal(value):
    return format(float(value), ".17f").rstrip("0").rstrip(".") + (
        ".0" if float(value).is_integer() else ""
    )


def match(op, a, b):
    if op == "exists":
        return a is not MISSING, "true" if a is not MISSING else "false"
    if a is MISSING:
        return False, "false"
    if op == "type":
        a = "integer" if b == "integer" and number(a) and float(a).is_integer() else json_type(a)
    if op in ("text", "contains"):
        result = isinstance(a, str) and b in a
        if isinstance(a, str) and len(a) <= 2048:
            return result, f"check_text({encoded(a)}, {encoded(b)}, true)"
        return result, str(result).lower()
    if op in ("gte", "lte") or number(b):
        if not number(a):
            return False, "false"
        op_id = {"eq": 0, "lte": 1, "gte": 2}[op]
        result = [a == b, a <= b, a >= b][op_id]
        if all(x == 0 or abs(x) >= 0.000001 for x in (a, b)):
            return result, f"check_number({literal(a)}, {literal(b)}, {op_id})"
        return result, str(result).lower()
    if isinstance(a, str) and isinstance(b, str) and len(a) <= 2048:
        return a == b, f"check_text({encoded(a)}, {encoded(b)}, false)"
    result = type(a) is type(b) and a == b
    return result, str(result).lower()


def public_path(path):
    path, sep, query = path.partition("?")
    fields = []
    for part in query.split("&"):
        key, eq, value = part.partition("=")
        fields.append(
            key + eq + (value if value.isdigit() and not SECRET.search(key) else "…") if eq else "…"
        )
    return path + sep + "&".join(fields) if sep else path


def evaluate(t, response, token=None):
    status, micros, text, error = response
    rows, expressions = [], []

    def add(label, want, got, result, expression):
        if token:
            want, got = want.replace(token, "•••"), got.replace(token, "•••")
        rows.append(dict(label=label, expected=want, actual=got, ok=result))
        expressions.append(expression)

    if error:
        add("Connection", "Complete response", error, False, "false")
    else:
        add(
            "HTTP status",
            str(t["status"]),
            str(status),
            status == t["status"],
            f"check_status({status}, {t['status']})",
        )
        add(
            "Response time",
            f"≤ {t['limitMs']} ms",
            f"{micros / 1000:g} ms",
            micros <= t["limitMs"] * 1000,
            f"within_budget({micros}, {t['limitMs']})",
        )
        try:
            doc = json.loads(text, parse_constant=invalid_constant)
        except (ValueError, RecursionError):
            doc = MISSING
        for c in t.get("checks", []):
            op, path, b = c["op"], c.get("path", ""), c.get("value")
            a = text if op == "text" else field(doc, path)
            result, expr = match(op, a, b)
            label = "Response text" if op == "text" else path or "JSON root"
            want = {
                "eq": "= ",
                "gte": "≥ ",
                "lte": "≤ ",
                "contains": "Contains ",
                "text": "Contains ",
                "type": "Type ",
                "exists": "Present",
            }[op]
            if op != "exists":
                want += display(b) if op != "type" else b
            got = display(a)
            if op == "type":
                got = b if result else json_type(a)
            if op == "exists":
                got = "Present" if result else "Missing"
            if op in ("text", "contains") and a is not MISSING:
                got = "Found" if result else "No match"
            if doc is MISSING and op != "text":
                got = "Invalid JSON"
            if SECRET.search(path) or (
                token and any(isinstance(x, str) and token in x for x in [a, b])
            ):
                expr = str(result).lower()
                want, got = "Redacted", "Match" if result else "Mismatch"
            add(label, want, got, result, expr)
    failed = [r for r in rows if not r["ok"]]
    hint = ""
    if failed:
        r = failed[0]
        hint = f"{r['label']} expected {r['expected']}, received {r['actual']}"
    return dict(
        name=t["name"],
        path=public_path(t["path"]),
        method=t["method"],
        status=status,
        ms=micros / 1000,
        ok=not failed,
        detail=hint,
        checks=rows,
    ), expressions


def blood_validate(expressions, items, execute):
    lines = [(ROOT / "contract.blood").read_text()]
    expected = {}
    for i, group in enumerate(expressions):
        for j, expr in enumerate(group):
            key = f"probe_{i}_{j}"
            lines.append(f'test "{key}" {{ assert {expr} }}')
            expected[key] = items[i]["checks"][j]["ok"]
    data = execute("\n".join(lines))
    found = {}
    for choice in data["choices"]:
        obs = choice["observation"]
        if obs["stop"] not in ("Complete", "Failed") or (
            obs["stop"] == "Failed" and "assertion_failed" not in obs["detail"]
        ):
            raise ValueError("An API assertion could not be evaluated by Blood.")
        found[choice["name"].split(".")[-1]] = obs["stop"] == "Complete"
    if found != expected:
        raise ValueError("Blood and the portable runner disagree. No result was published.")


def junit(record, path):
    total = sum(item["ms"] for item in record["items"]) / 1000
    root = ET.Element(
        "testsuite",
        name=record["name"],
        tests=str(len(record["items"])),
        failures=str(record["failed"]),
        errors="0",
        time=f"{total:.6f}",
    )
    for item in record["items"]:
        case = ET.SubElement(
            root,
            "testcase",
            classname="DevGuard.API",
            name=item["name"],
            time=f"{item['ms'] / 1000:.6f}",
        )
        if not item["ok"]:
            fail = ET.SubElement(case, "failure", message=item["detail"])
            fail.text = "\n".join(
                f"{c['label']} | {c['expected']} | {c['actual']}"
                for c in item["checks"]
                if not c["ok"]
            )
    data = ET.tostring(root, encoding="unicode", xml_declaration=True)
    Path(path).write_text(
        re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", "�", data),
        encoding="utf-8",
    )


def run_api(args, execute, history):
    suite = json.loads(Path(args.target or ROOT / "storefront.json").read_text(encoding="utf-8"))
    if args.base_url:
        suite["baseUrl"] = args.base_url
    validate(suite)
    sample = not args.base_url and (not args.target or suite.get("service") == "sample")
    broken = args.broken or (sample and suite.get("variant") == "v1")
    if args.broken and not sample:
        raise ValueError("--broken is only for the bundled local app.")
    if args.token_env and not args.base_url:
        raise ValueError("Set --base-url explicitly for a bearer token.")
    token = os.getenv(args.token_env) if args.token_env else None
    if args.token_env and (not token or not re.fullmatch(r"[!-~]+", token)):
        raise ValueError("Missing or invalid bearer token in environment.")
    key = hashlib.sha256(json.dumps([sample, suite], sort_keys=True).encode()).hexdigest()
    cases = suite["tests"]
    if args.failed_only:
        last = next(
            (r for r in history() if r.get("suiteId") == key and not r.get("partial")), None
        )
        if not last:
            raise ValueError("Run this full suite once before retrying failures.")
        failed = {i["name"] for i in last["items"] if not i["ok"]}
        cases = [t for t in cases if t["name"] in failed]
        if not cases:
            raise ValueError("The last full run has no failures.")
    if not (sample or args.allow_post) and any(t["method"] == "POST" for t in cases):
        raise ValueError(
            "This suite includes POST requests. Check the target, then use --allow-post."
        )
    items, expressions = [], []
    with local_app(broken=broken) if sample else nullcontext(suite["baseUrl"]) as base:
        for t in cases:
            item, expr = evaluate(t, request(base, t, token), token)
            items.append(item)
            expressions.append(expr)
    if args.engine == "blood":
        blood_validate(expressions, items, execute)
    for t in items:
        print(
            "PASS" if t["ok"] else "FAIL",
            t["method"],
            t["name"],
            t["status"] or "—",
            f"{t['ms']:.2f} ms",
            t["detail"],
        )
    passed = sum(t["ok"] for t in items)
    record = dict(
        mode="api",
        name=suite["name"],
        suiteId=key,
        partial=args.failed_only,
        engine="Blood VM" if args.engine == "blood" else "Python",
        target=("Local HTTP" if sample else valid_base(suite["baseUrl"]).netloc),
        sample=sample,
        bundled=sample and not args.target,
        variant=("v1" if broken else "v2") if sample else "",
        items=items,
        passed=passed,
        failed=len(items) - passed,
    )
    if not sample:
        # Distinguish API base paths on one host without publishing the raw URL.
        record["targetId"] = hashlib.sha256(suite["baseUrl"].rstrip("/").encode()).hexdigest()
    if isinstance(suite.get("project"), str) and suite["project"].strip():
        record["project"] = suite["project"].strip()
    if args.junit:
        junit(record, args.junit)
    return record
