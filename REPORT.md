# LLM Eval Infrastructure: Promptfoo, DeepEval, Braintrust, OpenAI Evals

*Prepared 1 December 2026; revised after review. Tool facts come from vendor docs and news retrieved that day; items I could not verify are marked. Start with [README.md](README.md) to run the suite.*

## 1. Executive summary

- **OpenAI's hosted Evals platform is effectively gone.** OpenAI's deprecation page lists existing evals as read-only from 31 Oct 2026 and the dashboard/API shutdown on **30 Nov 2026 (yesterday)**. It names Promptfoo as the replacement. Don't start anything new on it. The separate open-source `openai/evals` repo is a different, older project that this shutdown does not affect.
- **Promptfoo:** best default for a prompt-level suite you want in CI quickly. OpenAI announced the acquisition on 9 Mar 2026, and the project's npm page now says Promptfoo is part of OpenAI and remains open source under the MIT license. Treat roadmap independence as a risk worth watching.
- **DeepEval:** best fit if your team lives in Python and pytest, or you need RAG and agent metrics out of the box.
- **Braintrust:** best fit for a production regression loop, where traces become datasets, experiments are compared, and a PR check gates merges. It is a hosted platform.

**Stage guidance in one line:** prototype with Promptfoo (or DeepEval if you're Python-first); move to Braintrust when you have production traffic and need a dataset-to-CI loop; keep the cheap deterministic checks in whichever tool you already use.

## 2. Comparison matrix

| Dimension | Promptfoo | DeepEval | Braintrust | OpenAI Evals |
|---|---|---|---|---|
| **Form** | CLI and library, declarative YAML | Python library, pytest-style | Hosted platform plus SDKs (TS, Python, others) and `bt` CLI | Hosted dashboard/API (shut down 30 Nov 2026); legacy OSS repo |
| **License / hosting** | Open source (MIT); local-first; now part of OpenAI | Apache 2.0; optional Confident AI cloud | Commercial SaaS; SDK and `autoevals` library are open | OSS repo MIT; hosted platform retired |
| **Test-case format** | YAML, JSON/JSONL, CSV, JS/TS; Google Sheets and Azure Blob sources | `LLMTestCase` (input, actual_output, expected_output, retrieval_context); `Golden` and `EvaluationDataset` | `Eval(name, data, task, scores)`; rows of `input` / `expected` / `metadata` | Data source config plus `testing_criteria` graders; OSS repo uses JSONL plus YAML registry |
| **Exact / deterministic graders** | `equals`, `contains`, `regex`, `is-json` (with schema), `javascript`, `python`, `cost`, `latency`, `not-*` variants | Custom metric classes; mostly LLM- or NLP-based | `autoevals` includes Levenshtein, NumericDiff, JSON-style scorers; any function can be a scorer | String-check graders (hosted); basic match templates (OSS) |
| **LLM-as-judge** | `llm-rubric`, `similar`, `answer-relevance`, `context-faithfulness`, model-graded variants | G-Eval, DAG metric, Answer Relevancy, Faithfulness, Hallucination, Contextual Precision/Recall, agent metrics | `autoevals` LLM scorers (e.g. Factuality); 25+ built-in scorers; custom judge scorers | Score-model and label-model graders (hosted); model-graded templates (OSS) |
| **Rubric / threshold** | Per-assertion `threshold`, `weight`, `assert-set` | Per-metric `threshold` (0-1) with a generated `reason` | Scores 0-1; threshold policy defined in CI | Grader pass thresholds |
| **CI integration** | CLI exit code; works in any CI; documented CI/CD guide | `deepeval test run`, pytest exit code; any CI | `braintrustdata/eval-action` posts a PR comment; `bt eval --no-input --json` elsewhere | Was API-driven; no longer available |
| **Dataset management** | Files in git (best for review); external sheets/blobs | `EvaluationDataset`, synthetic generation, cloud datasets via Confident AI | Versioned datasets in the project; CSV/JSON upload; SDK `init_dataset`/`insert`; experiments pinned to dataset version | Dashboard datasets and logs/stored-completions sources (gone) |
| **Production feedback loop** | Limited (offline focus; red-teaming strength) | Via Confident AI: monitor, add production events to datasets | Strongest: traces, turn low-scoring traces into dataset rows, compare experiments | Logs data source (gone) |
| **Extras** | Red-teaming, security scanning, side-by-side matrix view | Red-teaming (40+ vulnerabilities), benchmarks (MMLU, GSM8K etc.), synthetic data | Playground for non-engineers, tracing, OTel ingestion, Loop assistant | n/a |
| **Main risk** | Now owned by OpenAI; priorities may shift toward OpenAI's platform | LLM-judge cost and variance; best features pull toward Confident AI cloud | Vendor lock-in and cost at scale; node/runtime requirements for the Action | Platform shut down |

## 3. How each tool handles the four things you asked about

**Test-case formats.** Promptfoo keeps cases as plain files (YAML/CSV) that diff cleanly in pull requests. DeepEval treats a case as a Python object, which is flexible but means datasets live in code or in its cloud. Braintrust stores rows as `input`/`expected`/`metadata` inside the platform and versions them. The OpenAI hosted model of data source plus graders was close to Braintrust's but is retired.

**Graders.** All three live tools support the same three tiers; the differences are in defaults.
1. *Exact/deterministic* (schema, enum, regex, equality, custom code): cheap, stable, run on every commit. Promptfoo has the richest built-in set.
2. *LLM-as-judge* (rubric prompts): needed for fuzzy properties like faithfulness or tone. DeepEval has the deepest ready-made library; Promptfoo's `llm-rubric` is the simplest to write; Braintrust's `autoevals` is the most uniform with its experiment view.
3. *Rubric with thresholds*: all expose a 0-1 score you can gate on. Pin the judge model and temperature, and spot-check judge verdicts against human labels, because judge drift looks like a regression.

**CI integration.** Promptfoo and DeepEval are "run a command, fail on non-zero" and so work anywhere. Braintrust adds a first-party GitHub Action that comments results on the PR and compares to a baseline experiment, which is nicer but ties you to its platform.

**Dataset management.** Git-tracked files are the most auditable for small suites. Past a few hundred cases, or once production traffic feeds the dataset, you want versioning, de-duplication and trace-to-row conversion, which is where Braintrust (and DeepEval + Confident AI) pull ahead.

## 4. Working eval suite (Promptfoo)

Files are in `llm-evals/` (zip attached). **Scope: this is a demo suite of 6 cases.** It shows the pattern (graders, gate, canary, CI). Production suites need roughly 50+ cases, including a growing set of real failures.

**Target prompt:** a support-ticket triage prompt that must return JSON with `category`, `priority`, `summary`, and must not repeat personal data.

| File | Role |
|---|---|
| `prompts/triage.txt` | The prompt under test |
| `tests/cases.yaml` | 6 cases (labels, outage priority, PII leak, fallback) |
| `assertions/check_triage.js` | Deterministic grader: enums, summary length, label match |
| `providers/mock_provider.js` | Offline stand-in model; `MOCK_MODE=regressed` simulates a bad change |
| `README.md` | Landing page with quick-start commands and verification status |
| `promptfooconfig.yaml` | Offline gate config (deterministic graders only; no API key); must pass |
| `promptfooconfig.regressed.yaml` | Canary: same tests against a regressed mock; **must fail** |
| `promptfooconfig.live.yaml` | Real model plus `llm-rubric` judge on the summary |
| `.github/workflows/evals.yml` | CI: offline gate + canary on every PR; live job opt-in; Promptfoo pinned to 0.125.1 |
| `offline_runner.py` | Stdlib+PyYAML mirror of the graders, used for verification here |

**Run it** (Promptfoo is pinned to `0.125.1`):
```bash
npx promptfoo@0.125.1 eval -c promptfooconfig.yaml            # offline gate: expect 6 passed
npx promptfoo@0.125.1 eval -c promptfooconfig.regressed.yaml  # canary: expect 6 failed
ANTHROPIC_API_KEY=... npx promptfoo@0.125.1 eval -c promptfooconfig.live.yaml
```

**Regression canary in CI.** The workflow runs the good config (must pass) and then the regressed config (must fail). The canary step requires a non-zero exit, at least one failed case and zero errors, so an infrastructure error cannot be mistaken for a successful catch. The live job runs only when the repository variable `RUN_LIVE_EVALS` is `true` and the PR is not from a fork, because Promptfoo's security guidance advises against running it with secrets on untrusted PRs.

**Verification status**
- **Confirmed on a real Promptfoo install, pinned version `promptfoo@0.125.1`** (user's Windows machine, Dec 2026): the offline gate config passes 6/6 and the regressed canary config fails 6/6 with 0 errors. The GitHub Actions workflow also ran green on a pull request: the offline gate passed, the canary failed as expected, and the live job was skipped. An earlier run on `promptfoo@latest` (version not recorded) had already shown the same regressed result.
- **Verified offline in the authoring sandbox:** YAML parsing of all configs and the workflow; Node syntax; the JS grader scores 6/6 on the good mock and catches an outage downgrade (`priority medium != high`) and a prose-wrapped response; the regressed provider config; the Python mirror (6/6 good, 0/6 regressed, exit codes 0 and 1); and the canary's output checks against real Promptfoo output (accepts a clean 6-failed run, rejects a run that only errored).
- **Still pending:** the live config with a real model and judge. The first attempt stopped at an account-credit error, so the model ID and rubric are untested.
- The mock regression is deliberately blunt (every response fails JSON parsing), so it proves the gate works, not that six cases catch subtle regressions.

## 5. Which to pick, by stage

| Stage | Pick | Why | Watch out for |
|---|---|---|---|
| **Prototype** (days to weeks, <50 cases, one prompt) | **Promptfoo** (or **DeepEval** if the app is Python) | Zero infrastructure, cases in git, side-by-side prompt/model comparison, results in minutes | Don't over-invest in LLM judges yet; start with deterministic checks |
| **RAG or agent app, Python team** | **DeepEval** | Ready-made faithfulness/relevancy/contextual metrics; pytest fits existing test habits | Judge cost and variance; pin judge model |
| **Pre-prod hardening** | Promptfoo + red-team plugins, or DeepEval red-teaming | Adversarial coverage (injection, PII, jailbreaks) | Security tests are not quality tests; keep both |
| **Prod regression** (live traffic, many contributors, release gating) | **Braintrust** (or Promptfoo-in-CI if you want to stay self-hosted and file-based) | Versioned datasets, baseline comparisons, PR comments, trace-to-dataset loop | Cost and lock-in; keep an export path for datasets |
| **Anything on OpenAI's hosted Evals** | **Migrate now** | Platform is shut down (30 Nov 2026) | Python and multi-graders don't convert mechanically; judge-based graders need re-validation |

**Practical rules whichever you choose**
1. Layer graders: deterministic checks on every commit, LLM judges on a smaller set, human review on a sample.
2. Keep a **golden regression set** that only grows: every production bug becomes a case.
3. Gate on a pass-rate threshold plus zero failures on a small must-pass "critical" subset.
4. Version the dataset with the prompt so a score change can be attributed to one or the other.
5. Pin judge model, temperature and rubric text; re-baseline deliberately when any of them changes.

## 6. Pricing (checked 1 Dec 2026; confirm before buying)

| Tool | What it costs | Notes |
|---|---|---|
| **Promptfoo** | Free, MIT-licensed CLI | Cost is the model and judge API calls you run. Paid hosted/enterprise tiers exist; I did not research them. |
| **DeepEval** | Free, Apache 2.0 library | Cost is judge-model calls. Optional Confident AI platform below. |
| **Confident AI** (DeepEval's platform) | Free: 2 seats, 1 project, 5 test runs/week. Starter $200/month per organization (unlimited seats). Team $2,000/month. Enterprise custom. | Older articles list per-seat prices ($19.99 and $49.99/user); the vendor's own page and a 17 Nov 2026 check show per-organization pricing, so treat per-seat figures as stale. Tracing overage about $1 per GB-month. |
| **Braintrust** | Starter $0 (1 GB data, 10k scores/month, 14-day retention). Pro $249/month (5 GB, 50k scores, 30-day retention). Enterprise custom. | Overage: $4/GB and $2.50 per 1k scores on Starter; $3/GB and $1.50 per 1k on Pro. Unlimited users on all plans. Included model-credit amounts differ between sources, so check the pricing page. Qualifying startups can apply for 6 to 12 months of free Pro. |
| **OpenAI Evals (hosted)** | n/a | Shut down 30 Nov 2026. |

**Next step: get quotes.** List prices cover entry tiers only. Before a buying decision, request quotes for Braintrust Enterprise and Confident AI Team/Enterprise, and estimate monthly judge-call volume (cases x judges x CI runs per month), which is often the larger cost with any of these tools.

## 7. Open questions to confirm

- Whether Promptfoo's governance, license or roadmap changes under OpenAI ownership (the npm page currently says MIT and open source).
- Promptfoo's paid hosted/enterprise pricing (not researched).
- I did not run DeepEval or Braintrust code; their rows come from documentation and vendor material, and Braintrust's own articles favor Braintrust.
- Pricing figures come from vendor pages and third-party summaries that disagree in places; verify on the live pages.

## Sources

- OpenAI API deprecations page (Evals read-only 31 Oct, shutdown 30 Nov 2026; Promptfoo recommended): developers.openai.com/api/docs/deprecations
- npm package page for promptfoo (version 0.125.1, MIT, "now part of OpenAI"); Promptfoo SECURITY policy (CI and secrets guidance)
- Braintrust pricing page and plans docs; Confident AI pricing page and a 17 Nov 2026 pricing check (markaicode)
- OpenAI, "OpenAI to acquire Promptfoo" (9 Mar 2026): openai.com/blog/openai-to-acquire-promptfoo; TechCrunch coverage of the same date
- Promptfoo docs: promptfoo.dev/docs/configuration/expected-outputs and /docs/configuration/guide
- DeepEval README: github.com/confident-ai/deepeval
- Braintrust docs, "Run in CI": braintrust.dev/docs/evaluate/run-in-ci; Braintrust article on GitHub Actions eval pipelines (Sept 2026)
- Langfuse and Evals Review migration guides for OpenAI Evals (shutdown dates and migration notes)
