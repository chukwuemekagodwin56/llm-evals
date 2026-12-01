# LLM Eval Infrastructure: Promptfoo, DeepEval, Braintrust, OpenAI Evals

*Prepared 1 December 2026. Tool facts come from vendor docs and news retrieved today; items I could not verify are marked.*

## 1. Executive summary

- **OpenAI's hosted Evals platform is effectively gone.** OpenAI's deprecation page lists existing evals as read-only from 31 Oct 2026 and the dashboard/API shutdown on **30 Nov 2026 (yesterday)**. It names Promptfoo as the replacement. Don't start anything new on it. The separate open-source `openai/evals` repo is a different, older project that this shutdown does not affect.
- **Promptfoo:** best default for a prompt-level suite you want in CI quickly. OpenAI announced on 9 Mar 2026 that it will acquire Promptfoo, saying it expects to keep building the open-source offering. I did not confirm that the deal has closed.
- **DeepEval:** best fit if your team lives in Python and pytest, or you need RAG and agent metrics out of the box.
- **Braintrust:** best fit for a production regression loop, where traces become datasets, experiments are compared, and a PR check gates merges. It is a hosted platform.

**Stage guidance in one line:** prototype with Promptfoo (or DeepEval if you're Python-first); move to Braintrust when you have production traffic and need a dataset-to-CI loop; keep the cheap deterministic checks in whichever tool you already use.

## 2. Comparison matrix

| Dimension | Promptfoo | DeepEval | Braintrust | OpenAI Evals |
|---|---|---|---|---|
| **Form** | CLI and library, declarative YAML | Python library, pytest-style | Hosted platform plus SDKs (TS, Python, others) and `bt` CLI | Hosted dashboard/API (shut down 30 Nov 2026); legacy OSS repo |
| **License / hosting** | Open source (MIT per repo README); local-first; acquisition by OpenAI announced | Apache 2.0; optional Confident AI cloud | Commercial SaaS; SDK and `autoevals` library are open | OSS repo MIT; hosted platform retired |
| **Test-case format** | YAML, JSON/JSONL, CSV, JS/TS; Google Sheets and Azure Blob sources | `LLMTestCase` (input, actual_output, expected_output, retrieval_context); `Golden` and `EvaluationDataset` | `Eval(name, data, task, scores)`; rows of `input` / `expected` / `metadata` | Data source config plus `testing_criteria` graders; OSS repo uses JSONL plus YAML registry |
| **Exact / deterministic graders** | `equals`, `contains`, `regex`, `is-json` (with schema), `javascript`, `python`, `cost`, `latency`, `not-*` variants | Custom metric classes; mostly LLM- or NLP-based | `autoevals` includes Levenshtein, NumericDiff, JSON-style scorers; any function can be a scorer | String-check graders (hosted); basic match templates (OSS) |
| **LLM-as-judge** | `llm-rubric`, `similar`, `answer-relevance`, `context-faithfulness`, model-graded variants | G-Eval, DAG metric, Answer Relevancy, Faithfulness, Hallucination, Contextual Precision/Recall, agent metrics | `autoevals` LLM scorers (e.g. Factuality); 25+ built-in scorers; custom judge scorers | Score-model and label-model graders (hosted); model-graded templates (OSS) |
| **Rubric / threshold** | Per-assertion `threshold`, `weight`, `assert-set` | Per-metric `threshold` (0-1) with a generated `reason` | Scores 0-1; threshold policy defined in CI | Grader pass thresholds |
| **CI integration** | CLI exit code; works in any CI; documented CI/CD guide | `deepeval test run`, pytest exit code; any CI | `braintrustdata/eval-action` posts a PR comment; `bt eval --no-input --json` elsewhere | Was API-driven; no longer available |
| **Dataset management** | Files in git (best for review); external sheets/blobs | `EvaluationDataset`, synthetic generation, cloud datasets via Confident AI | Versioned datasets in the project; CSV/JSON upload; SDK `init_dataset`/`insert`; experiments pinned to dataset version | Dashboard datasets and logs/stored-completions sources (gone) |
| **Production feedback loop** | Limited (offline focus; red-teaming strength) | Via Confident AI: monitor, add production events to datasets | Strongest: traces, turn low-scoring traces into dataset rows, compare experiments | Logs data source (gone) |
| **Extras** | Red-teaming, security scanning, side-by-side matrix view | Red-teaming (40+ vulnerabilities), benchmarks (MMLU, GSM8K etc.), synthetic data | Playground for non-engineers, tracing, OTel ingestion, Loop assistant | n/a |
| **Main risk** | Ownership change (OpenAI) could shift priorities | LLM-judge cost and variance; best features pull toward Confident AI cloud | Vendor lock-in and cost at scale; node/runtime requirements for the Action | Platform shut down |

## 3. How each tool handles the four things you asked about

**Test-case formats.** Promptfoo keeps cases as plain files (YAML/CSV) that diff cleanly in pull requests. DeepEval treats a case as a Python object, which is flexible but means datasets live in code or in its cloud. Braintrust stores rows as `input`/`expected`/`metadata` inside the platform and versions them. The OpenAI hosted model of data source plus graders was close to Braintrust's but is retired.

**Graders.** All three live tools support the same three tiers; the differences are in defaults.
1. *Exact/deterministic* (schema, enum, regex, equality, custom code): cheap, stable, run on every commit. Promptfoo has the richest built-in set.
2. *LLM-as-judge* (rubric prompts): needed for fuzzy properties like faithfulness or tone. DeepEval has the deepest ready-made library; Promptfoo's `llm-rubric` is the simplest to write; Braintrust's `autoevals` is the most uniform with its experiment view.
3. *Rubric with thresholds*: all expose a 0-1 score you can gate on. Pin the judge model and temperature, and spot-check judge verdicts against human labels, because judge drift looks like a regression.

**CI integration.** Promptfoo and DeepEval are "run a command, fail on non-zero" and so work anywhere. Braintrust adds a first-party GitHub Action that comments results on the PR and compares to a baseline experiment, which is nicer but ties you to its platform.

**Dataset management.** Git-tracked files are the most auditable for small suites. Past a few hundred cases, or once production traffic feeds the dataset, you want versioning, de-duplication and trace-to-row conversion, which is where Braintrust (and DeepEval + Confident AI) pull ahead.

## 4. Working eval suite (Promptfoo)

Files are in `llm-evals/` (zip attached).

**Target prompt:** a support-ticket triage prompt that must return JSON with `category`, `priority`, `summary`, and must not repeat personal data.

| File | Role |
|---|---|
| `prompts/triage.txt` | The prompt under test |
| `tests/cases.yaml` | 6 cases (labels, outage priority, PII leak, fallback) |
| `assertions/check_triage.js` | Deterministic grader: enums, summary length, label match |
| `providers/mock_provider.js` | Offline stand-in model; `MOCK_MODE=regressed` simulates a bad change |
| `promptfooconfig.yaml` | Offline config (deterministic graders only; no API key) |
| `promptfooconfig.live.yaml` | Real model plus `llm-rubric` judge on the summary |
| `.github/workflows/evals.yml` | PR gate; fails the job on any failing case |
| `offline_runner.py` | Stdlib+PyYAML mirror of the graders, used for verification here |

**Run it:**
```bash
npx promptfoo@latest eval -c promptfooconfig.yaml          # offline, no key
ANTHROPIC_API_KEY=... npx promptfoo@latest eval -c promptfooconfig.live.yaml
python3 offline_runner.py good && python3 offline_runner.py regressed   # gate demo
```

**What I verified, and what I did not.** The sandbox has no network, so I could not install or execute Promptfoo itself.
- Verified: all YAML files parse; both JS files pass a syntax check; the JS grader scores 6/6 on the good mock; it correctly fails a valid-JSON outage downgrade (`priority medium != high`, score 0.8) and a prose-wrapped response (`not valid JSON`); the Python mirror passes 6/6 on the good variant (exit 0) and fails 0/6 on the regressed variant (exit 1), demonstrating the CI gate.
- **Not verified:** that Promptfoo itself accepts these configs end to end, and the live config with a real model and judge. The config follows Promptfoo's documented format (`file://` tests, `is-json` with schema, `javascript` and `llm-rubric` assertions), but run the offline config once before relying on it. Model IDs in the live config go stale quickly, so confirm them against your provider's current list.
- The mock regression is deliberately blunt (every response fails JSON parsing), so the "regressed" run shows the gate works, not that these 6 cases would catch every subtle regression. Real suites need more cases.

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

## 6. Open questions to confirm

- Whether the OpenAI-Promptfoo acquisition has closed and whether Promptfoo's licensing or roadmap has changed since the March announcement.
- Current pricing and seat limits for Braintrust and Confident AI (not researched).
- I did not run DeepEval or Braintrust code; their rows come from documentation and vendor material, and Braintrust's own articles are naturally favorable to Braintrust.

## Sources

- OpenAI API deprecations page (Evals read-only 31 Oct, shutdown 30 Nov 2026; Promptfoo recommended): developers.openai.com/api/docs/deprecations
- OpenAI, "OpenAI to acquire Promptfoo" (9 Mar 2026): openai.com/blog/openai-to-acquire-promptfoo; TechCrunch coverage of the same date
- Promptfoo docs: promptfoo.dev/docs/configuration/expected-outputs and /docs/configuration/guide
- DeepEval README: github.com/confident-ai/deepeval
- Braintrust docs, "Run in CI": braintrust.dev/docs/evaluate/run-in-ci; Braintrust article on GitHub Actions eval pipelines (Sept 2026)
- Langfuse and Evals Review migration guides for OpenAI Evals (shutdown dates and migration notes)
