"""Compare complete DevGuard runs by test identity, independently of request order."""

import json
from pathlib import Path


def index_run(run):
    if not isinstance(run, dict) or run.get("mode") not in ("api", "demo", "test", "verify"):
        raise ValueError("Choose a DevGuard run JSON file, not a suite definition.")
    if run.get("partial"):
        raise ValueError("Retries are partial. Compare two full runs.")
    if not isinstance(run.get("items"), list) or not run["items"]:
        raise ValueError("The run contains no test results.")
    index = {}
    for item in run["items"]:
        if not isinstance(item, dict) or type(item.get("ok")) is not bool:
            raise ValueError("Every test needs a boolean result.")
        name = item.get("name")
        if not isinstance(name, str) or not name.strip() or name in index:
            raise ValueError("Each test must have a unique name.")
        if run["mode"] == "api" and (
            item.get("method") not in ("GET", "POST") or not isinstance(item.get("path"), str)
        ):
            raise ValueError("Incomplete API request identity.")
        index[name] = item
    return index


def scope(run):
    if run["mode"] != "api":
        return "blood", run.get("project") or "Storefront"
    sample = bool(run.get("sample"))
    target = "sample" if sample else run.get("targetId")
    if not target:
        raise ValueError("Run the API again to record its full target identity.")
    if not run.get("name"):
        raise ValueError("Missing API suite name or target.")
    project = run.get("project") or ("Storefront" if sample else run.get("target"))
    return "api", project, run["name"], sample, target


def compare(before, after):
    old, new = index_run(before), index_run(after)
    if scope(before) != scope(after):
        raise ValueError("Choose runs from the same project, suite and target.")
    if old.keys() != new.keys():
        raise ValueError("The test list differs. Compare runs with the same tests.")
    groups = {"regressions": [], "fixed": [], "still_failing": [], "still_passing": []}
    for name, item in new.items():
        prior = old[name]
        if any(item.get(k) != prior.get(k) for k in ("method", "path")):
            raise ValueError("A request method or endpoint changed. Choose a matching run.")
        if item["ok"]:
            key = "still_passing" if prior["ok"] else "fixed"
        else:
            key = "regressions" if prior["ok"] else "still_failing"
        groups[key].append(name)
    return groups


def compare_files(baseline, candidate, as_json=False):
    result = compare(*(json.loads(Path(p).read_text(encoding="utf-8")) for p in (baseline, candidate)))
    if as_json:
        print(json.dumps(result))
    else:
        for key, names in result.items():
            print(key.replace("_", " ").capitalize(), len(names))
            if key != "still_passing":
                for name in names:
                    print("  ", json.dumps(name, ensure_ascii=False))
    return int(bool(result["regressions"]))
