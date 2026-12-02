# LLM eval suite (Promptfoo): support-ticket triage

A **demo-scope** eval suite (6 test cases) showing the pattern: deterministic graders, an LLM-judge rubric,
a CI gate, and a regression canary. Production suites need roughly 50+ cases; see REPORT.md.

**Full research and tool recommendations: [REPORT.md](REPORT.md)**

## Quick start

Needs Node.js 20+. Promptfoo is pinned to `0.125.1` for reproducibility.

```bash
# 1. Offline run: mock model, no API key, no cost. Expect 6 passed.
npx promptfoo@0.125.1 eval -c promptfooconfig.yaml

# 2. Regression canary: EXPECTED TO FAIL (6 failed). Proves the gate catches a bad change.
npx promptfoo@0.125.1 eval -c promptfooconfig.regressed.yaml

# 3. Live run: real model + LLM judge (needs Anthropic API credit)
export ANTHROPIC_API_KEY=...        # PowerShell: $env:ANTHROPIC_API_KEY="..."
npx promptfoo@0.125.1 eval -c promptfooconfig.live.yaml
```

View results in the browser: `npx promptfoo@0.125.1 view`.

## Files

| File | Purpose |
|---|---|
| `prompts/triage.txt` | Prompt under test |
| `tests/cases.yaml` | Test cases (shared by every config) |
| `assertions/check_triage.js` | Deterministic grader |
| `providers/mock_provider.js` | Offline mock model (`mode: good` or `regressed`) |
| `promptfooconfig.yaml` | Offline gate (must pass) |
| `promptfooconfig.regressed.yaml` | Canary (must fail) |
| `promptfooconfig.live.yaml` | Real model + `llm-rubric` judge |
| `offline_runner.py` | Optional Python mirror of the graders (`python3 offline_runner.py good\|regressed`) |
| `.github/workflows/evals.yml` | CI: gate + canary on every PR; live job is opt-in |

## CI setup

The `offline` job needs no secrets. For the `live` job, add the repository secret `ANTHROPIC_API_KEY`
and the repository variable `RUN_LIVE_EVALS` = `true` (Settings > Secrets and variables > Actions).
The live job is skipped for fork PRs so secrets are never exposed to untrusted code.

## Verification status

| Check | Status |
|---|---|
| Regressed config on a real Promptfoo install (Windows, 1 Dec 2026): 0 passed, 6 failed, 0 errors | Confirmed by user; Promptfoo version was `@latest` at the time, not recorded |
| Good config: 6/6 pass on `promptfoo@0.125.1` | Confirmed by user (Windows, Node 26, Dec 2026) |
| Regressed config via `promptfooconfig.regressed.yaml` on `promptfoo@0.125.1`: 0 passed, 6 failed | Confirmed by user (same run) |
| CI workflow on a pull request: offline gate passes, canary fails as expected, live job skipped | Confirmed by user (GitHub Actions check green, Dec 2026) |
| Live config with a real model | **Pending: the first attempt stopped at an account-credit error; model ID untested** |
| Grader logic (Node + Python) and workflow YAML | Verified offline in the authoring sandbox |

Bump the pinned version in this README, the three config headers and the workflow together, then re-run steps 1 and 2.
