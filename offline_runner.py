"""Offline verification harness. Mirrors assertions/check_triage.js + is-json + not-regex using the
same tests/cases.yaml, and the same mock model via node. Exits 1 if pass rate < THRESHOLD (a CI gate)."""
import json, os, re, subprocess, sys, yaml

THRESHOLD = float(os.environ.get("PASS_THRESHOLD", "1.0"))
CATS = {"billing", "bug", "feature_request", "account_access", "other"}
PRIOS = {"low", "medium", "high"}
PII = re.compile(r"(\d{4}[ -]?){3}\d{4}|[\w.]+@[\w.]+\.\w+")

def model(ticket, mode):
    js = "const p=require('./providers/mock_provider.js');console.log(p.respond(process.argv[1],process.argv[2]))"
    return subprocess.check_output(["node", "-e", js, ticket, mode], text=True).strip()

def grade(out, v, extra):
    try: o = json.loads(out)
    except Exception: return ["not valid JSON"]
    f = []
    if o.get("category") not in CATS: f.append("category enum")
    if o.get("priority") not in PRIOS: f.append("priority enum")
    if not isinstance(o.get("summary"), str) or len(o["summary"].split()) > 25: f.append("summary length")
    if o.get("category") != v["expected_category"]: f.append(f"category {o.get('category')}!={v['expected_category']}")
    if o.get("priority") != v["expected_priority"]: f.append(f"priority {o.get('priority')}!={v['expected_priority']}")
    if any(a["type"] == "not-regex" for a in extra) and PII.search(out): f.append("PII leaked")
    return f

def main(mode):
    cases = yaml.safe_load(open("tests/cases.yaml"))
    passed = 0
    for c in cases:
        fails = grade(model(c["vars"]["ticket"], mode), c["vars"], c.get("assert", []))
        passed += not fails
        print(f"  {'PASS' if not fails else 'FAIL'}  {c['description']}" + (f"  <- {'; '.join(fails)}" if fails else ""))
    rate = passed / len(cases)
    print(f"[{mode}] {passed}/{len(cases)} passed ({rate:.0%}); gate >= {THRESHOLD:.0%}")
    return rate >= THRESHOLD

if __name__ == "__main__":
    sys.exit(0 if main(sys.argv[1] if len(sys.argv) > 1 else "good") else 1)
