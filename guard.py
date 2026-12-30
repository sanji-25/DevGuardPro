import argparse
import json
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

import api
import comparison
import storefront

ROOT = Path(__file__).resolve().parent
RUNS = ROOT / "runs"
RUNS.mkdir(exist_ok=True)
rules = {
    "shipping": (500, lambda x: 40 if x < 500 else 0),
    "discount": (1000, lambda x: 0 if x < 1000 else x // 10),
    "points": (100, lambda x: x // 100),
}


def generate():
    cases = {}
    for name, (boundary, expected) in rules.items():
        for x in (0, 1, boundary - 1, boundary, boundary + 1, 5000):
            cases[f"{name}_{x}"] = f"assert {name}({x}) == {expected(x)}"
    return cases


def read(file):
    return json.loads(file.read_text()) if file.exists() else {}


def read_history():
    return [read(p) for p in sorted(RUNS.glob("*.json"), reverse=True)]


def report():
    history = read_history()
    if not history:
        sys.exit("Run python3 guard.py test first.")
    page = (ROOT / "template.html").read_text(encoding="utf-8")
    for name in ("fonts.css", "style.css", "hero.js", "app.js", "runner.js", "editor.js", "results.js"):
        page = page.replace("/*" + name + "*/", (ROOT / name).read_text(encoding="utf-8"))
    page = page.replace(
        "/*SHOP*/", json.dumps(read(ROOT / "storefront.json")).replace("<", r"\u003c")
    )
    payload = json.dumps(history[:60]).replace("<", r"\u003c")
    (ROOT / "DevGuardPro.html").write_text(page.replace("/*DATA*/", payload), encoding="utf-8")
    print("Open DevGuardPro.html")


def execute(source, extra=()):
    with tempfile.TemporaryDirectory() as directory:
        shutil.copy(ROOT / "package.blood", directory)
        (Path(directory) / "main.blood").write_text(source)
        proc = subprocess.run(
            ["blood", "test", "--engine", "vm", "--json", *extra],
            cwd=directory,
            capture_output=True,
            text=True,
        )
        try:
            data = json.loads(proc.stdout)
            if (
                not data["executed"]
                or data["refused"]
                or data["executed"] != data["passed"] + data["failed"]
            ):
                raise ValueError
        except (KeyError, ValueError):
            sys.exit(proc.stderr + proc.stdout or "No tests executed")
        return data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "mode", choices=["test", "demo", "verify", "report", "replay", "api", "serve", "compare"]
    )
    parser.add_argument("target", nargs="?")
    parser.add_argument("candidate", nargs="?", help="For compare, supply baseline.json then candidate.json")
    parser.add_argument("--json", action="store_true", help="Print comparison groups as JSON")
    parser.add_argument("--base-url")
    parser.add_argument("--allow-post", action="store_true")
    parser.add_argument("--broken", action="store_true")
    parser.add_argument("--failed-only", action="store_true")
    parser.add_argument("--token-env")
    parser.add_argument("--engine", choices=["blood", "python"], default="blood")
    parser.add_argument("--junit", type=Path)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    if args.mode == "compare":
        if not args.target or not args.candidate:
            parser.error("Use compare BASELINE.json CANDIDATE.json [--json].")
        try:
            return comparison.compare_files(args.target, args.candidate, args.json)
        except (ValueError, OSError, RecursionError) as exc:
            parser.error(str(exc))
    if args.candidate or args.json:
        parser.error("A second file and --json are only valid for compare.")
    if args.mode == "serve":
        return storefront.serve(args.port, args.open)
    if args.mode == "api":
        if args.engine == "blood" and not shutil.which("blood"):
            parser.error("Blood is missing. Install Blood or add --engine python.")
        try:
            record = api.run_api(args, execute, read_history)
        except (OSError, ValueError, TypeError, OverflowError, RecursionError) as exc:
            parser.error(str(exc))
        record["time"] = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
        (RUNS / (record["time"] + ".json")).write_text(json.dumps(record, indent=2))
        print(record["passed"], "passed,", record["failed"], "failed")
        report()
        return int(record["failed"] > 0)
    if args.mode == "report":
        return report()
    if not shutil.which("blood"):
        sys.exit("Install Blood and check PATH first.")
    if args.mode == "replay":
        for path in sorted(RUNS.glob("*.json"), reverse=True):
            previous = read(path)
            if previous.get("mode") == "api":
                continue
            for item in previous["items"]:
                if not item["ok"] and (not args.target or args.target == item["name"]):
                    token = item["rerun"].split()
                    extra = (
                        ["--replay", token[token.index("--replay") + 1]]
                        if "--replay" in token
                        else ["devguard." + item["name"]]
                    )
                    result = execute(path.with_suffix(".txt").read_text(), extra)
                    print(item["name"], result["choices"][0]["observation"]["detail"])
                    return int(result["failed"] > 0)
        sys.exit("No matching failure in history.")
    source = (ROOT / "main.blood").read_text()
    if args.mode == "demo":
        if "total >= 500" not in source:
            sys.exit("Demo requires the original shipping rule.")
        source = source.replace("total >= 500", "total > 500", 1)
    regfile = ROOT / "regressions.json"
    saved = read(regfile)
    cases = {} if args.mode == "verify" else {**generate(), **saved}
    for key, body in cases.items():
        source += f'\ntest "{key}" {{ {body} }}\n'
    data = execute(source)
    items = []
    for choice in data["choices"]:
        obs = choice["observation"]
        key = choice["name"].split(".")[-1]
        ok = obs["stop"] == "Complete"
        hint = ""
        if not ok and key in cases:
            saved[key] = cases[key]
            name, number = key.rsplit("_", 1)
            hint = (
                "Check inclusive comparison at the threshold."
                if int(number) == rules[name][0]
                else "Check the rule and integer rounding for this input."
            )
        elif not ok:
            hint = "Replay the generated case and inspect the violated property."
        item = dict(
            name=key,
            ok=ok,
            detail=obs["detail"],
            count=obs["ran"],
            hint=hint,
            rule=cases.get(key, "Generated property"),
            rerun=obs["rerun"],
        )
        items.append(item)
        if not ok:
            print("FAIL", key, obs["detail"], hint)
    if sum(not i["ok"] for i in items) != data["failed"]:
        sys.exit("Unexpected Blood result format.")
    regfile.write_text(json.dumps(saved, indent=2))
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    record = dict(
        mode=args.mode, time=stamp, items=items, passed=data["passed"], failed=data["failed"]
    )
    (RUNS / (stamp + ".txt")).write_text(source)
    (RUNS / (stamp + ".json")).write_text(json.dumps(record, indent=2))
    print(data["passed"], "passed,", data["failed"], "failed")
    report()
    return int(data["failed"] > 0)


if __name__ == "__main__":
    sys.exit(main())
