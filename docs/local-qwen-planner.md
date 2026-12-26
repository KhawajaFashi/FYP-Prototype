# Local Qwen3.5-4B planner

CRUCIBLE can use the pretrained `qwen3.5:4b` model through the existing local
Ollama service. This is an inference baseline, before fine-tuning. The current
Phase 4 prompt, candidate library and response schema still limit planning depth.

## Install and select

Install the model with `ollama pull qwen3.5:4b`. The installed Ollama package on
10 December 2026 is 3.3 GB, Q4_K_M, with a 4.2B language model; CRUCIBLE sends text only.
GPU memory usage also includes runtime/context allocations. A 4 GB GPU may need
CPU/system-RAM offloading; download size is not a GPU-memory guarantee.

Set the following project `.env` entry:

```dotenv
CRUCIBLE_PLANNER_MODEL=qwen3.5:4b
```

Apply it from the repository root:

```powershell
docker compose up -d --no-deps planner
Invoke-RestMethod http://127.0.0.1:5000/api/planner/status
```

The status should show `qwen3.5:4b` and `available: true`. Only the planner service
needs recreating; the backend and industrial sandbox need no restart. CRUCIBLE
keeps its existing 8,192-token window, structured JSON output, thinking disabled,
and backend validation for this baseline. Training does not occur in Ollama.

## Test through CRUCIBLE

Open the petroleum-terminal sandbox, then **Analysis → Plan security tests**.
Use **Refresh Analysis and plan**, choose an objective and permitted targets,
then generate. Inspect model identity in Evidence and export the saved JSON.
Review rationale for unsupported assertions even when structural checks pass.

For a repeatable single-objective integration test, substitute the actual sandbox
UUID and a new output directory:

```powershell
node scripts/evaluate-phase4.mjs --live --sandbox <UUID> --runs 1 --objectives control_authorization --output output/qwen35-4b-evaluation
```

This refreshes discovery, source analysis and security context, generates a real
proposal and saves HTML/JSON evaluation evidence. It executes no plan steps.
Structural acceptance is not a planning-quality or vulnerability-confirmation score.

## Switch back

Change `.env` to `CRUCIBLE_PLANNER_MODEL=gemma4:12b` and rerun
`docker compose up -d --no-deps planner`. The installed Gemma model and previous
saved plans remain available. New plans retain their actual model digest.

Sources: https://ollama.com/library/qwen3.5:4b and
https://docs.ollama.com/api/chat.

## Installed baseline — 10 December 2026

Ollama 0.32.1, model digest
`d8b0f5e9760cd1682034f292d7ef72ec46f432149be0df7574bf2d6e92e38c04`.
The initial structured JSON smoke test passed with thinking disabled and an
8,192-token context. The 19-token response generated at about 7.3 tokens/second;
total cold-request time was 108 seconds, including 50 seconds reported model load.
This short smoke test does not measure full-plan speed or quality.

On this RTX A1000 4 GB / 16 GB RAM laptop, `ollama ps` reported a 3.9 GB loaded
allocation with 54%/46% CPU/GPU split. These are observed runtime values, not
guarantees for other context lengths or workloads. The `.env` model selection
is applied through Compose; the fallback default in source remains Gemma.

### Integration acceptance

The first real request was rejected for invalid dependency references. A captured
diagnostic response used prerequisite ID `p1` where a step ID was required. The
provider JSON grammar now restricts dependency values to `s1` through `s6`;
backend validation still rejects self, forward and missing dependencies. Thirteen
Python adapter tests and 35 focused backend planning tests passed.

A fresh six-target control-authorization run then generated and saved three
unexecuted steps with Qwen: 6,282 prompt tokens, 397 output tokens and 123.622
seconds reported inference. The full refresh-to-save workflow took about
3 minutes 28 seconds. The source/deployment recheck passed and the evidence was
current at generation. All eight petroleum-terminal container IDs, start times
and restart counts matched the before-test snapshot.

Local evidence:
- [Successful evaluation](../output/qwen35-4b-evaluation-step-ids/report.html)
- [Setup acceptance](../output/qwen35-4b-setup/acceptance.json)
- [Initial rejected attempt](../output/qwen35-4b-evaluation/report.html)
- [Standalone smoke test](../output/qwen35-4b-setup/smoke.json)

These checks establish local integration only. The generated proposal remains
basic under the existing Phase 4 contract. Its expected-evidence wording sometimes
emphasizes absence of unauthorized capability rather than balanced outcomes;
the mention of Node-RED also requires relevance review against supplied evidence.
No human accuracy score or model superiority claim follows from automated acceptance.
