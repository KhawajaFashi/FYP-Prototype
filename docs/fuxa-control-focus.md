# F02/F04 control-generation diagnosis and focused rerun

V6 changes the control-specific model input and instruction guidance. The model
continues to author every procedure instruction; instructions are free strings,
not schema constants or backend substitutions. No weights are fine-tuned.

## Evidence-supported causes

- F02's source exposes `[false, true]` as valid **type** choices while both wire
  requests require one unresolved owner-approved value. V5's generic instruction
  fields and shortened example omit the actor request steps. The retained model
  instruction incorrectly chooses false for restricted and true for permitted.
- Comparison, actor outcomes and recovery sequencing are left to generic prose.
  F04 consequently expects a permitted functional mismatch and compares responses
  with baseline instead of independent state with approved V.
- F04 mixes CURRENT unavailable observation with a FUTURE conditional test. The
  output selects the correct blocker while describing the future test incorrectly.
- The old restoration heuristic also attributes the wrong cause: an `if` about
  skipping the permitted trial makes an otherwise unconditional restore look
  conditional. Correcting that heuristic does not make F04 valid; its permitted
  outcome/comparison remain wrong.
- The expected-denial check exempts any stop condition mentioning “permitted” or
  “prohibited”. That lets F02 label 401/403 a prohibited effect and skip the positive
  comparison. New tests isolate this error independently of the wrong values.

These are observed input/schema/validation weaknesses, not a claim to observe the
model's hidden reasoning or prove a single causal explanation from two samples.

## Generation changes

`planner/control_guidance.py` derives a short final control brief from the actual
contracts. It defines a single shared V, fresh independent baseline B, explicit
current execution blockers, future request conditions, B/V/B state comparisons,
and separate continuation/recovery branches. It is appended after the evidence
data. Seven action-specific instructions appear in the actual model message as
well as in schema descriptions.

The control system prompt focuses on this one task. V5 worked-example cards are
not injected for V6 control generation. Existing reference files remain preserved
for provenance and review; `controlReference` is null and `controlGuidance`
identifies the contract-derived input source.

The provider view omits only `operations[0].operation.allowedValues`, with the
omission explicitly disclosed. Bool binding, exact matched wire requests, policy
uncertainty, observer state, impact scope, evidence, advisory conflicts and
historical qualifications remain unchanged. The original full context is retained.
Known approved booleans remain exact; unresolved values remain symbolic. A no-op
approved value requires a newly reviewed contract instead of an invented value.

Current F04 remains `blocked_readback`. No baseline, request or restoration write
is possible now. The model must describe the future paired test after observation
is established and a new context verified. Expected permitted success is state=V;
permitted failure is a separate functional mismatch. Expected restricted denial
with unchanged B continues. Prohibited restricted effect skips permitted and
recovers recorded B. Normal permitted trials also recover B within the budget.

## Validation and provenance

New regressions allow unconditional restoration followed by a conditional skip,
reject expected functional mismatch, and reject relabelling expected 401/403 as a
prohibited effect. Contradictory AI prose is rejected, not silently repaired.

The original context hash remains bound to the source snapshot. Exact effective
input text is returned as `modelInput` and stored with its SHA-256. Saved-plan
auditing detects altered input bytes. The harness independently checks that the
provider view equals the original context with only the declared type-choice
omission. It freezes the guidance module, adapter, source data and original model
JSON. V5 historical provenance remains supported.

The local run keeps Qwen3.5:4B, the 8192-token window, 2200-token output reserve,
temperature 0.1 and disabled thinking. This is a targeted development regression
on two previously seen cases, not an unseen accuracy evaluation. Public outcome
and recovery fields remain backend-authored; raw procedure text remains AI-authored.

```powershell
docker compose up --build --detach --wait planner backend
node scripts/evaluate-fuxa-pack.mjs --live --pack evaluation/fuxa/pack-control-references-v5.json --identity-fixture output/fuxa-control-references-v5-2026-12-15/identity-evidence.json --cases F02,F04 --output output/fuxa-control-focus-v6-2026-12-17/evaluation
npm test
docker compose exec -T planner python -m unittest -v test_app.py
```

## Focused results — 17 December 2026

Two fresh calls to the unchanged Qwen3.5:4B digest completed. Under identical
final validation rules, the retained V5 F02/F04 responses score **0/2 accepted
for review**, and the new V6 responses score **2/2 accepted for review**. This is
contract compliance on two seen development cases, not measured model accuracy.

F02 uses one unresolved V for both requests, explicit independent B/V/B
comparisons, expected-denial continuation, prohibited-effect immediate recovery,
and recovery after any permitted trial. F04 retains unavailable readback and
requires rebuilding context; its future procedure uses the same V, compares
permitted state before restoration, and separates functional mismatch from bypass.
Both original context hashes match V5, including all unknown-policy and observer
facts. Exact effective inputs and original response hashes verify for both cases.

The frozen initial generation accepted F02 and rejected F04. F04's comparison
said “permitted must equal V before restoration”; the validator required the word
“approved”. Final validation recognizes V only when both actor instructions name
V and both canonical request values match. Regressions reject contradictory
literal assignments, different actor symbols and wrong comparison stages. This
precision fix reclassifies F04; its original rejection and model bytes remain
unchanged. Neither a retry nor a rewritten model response produced acceptance.

Remaining review issues are preserved: both headings emphasize the restricted
actor; stop text should say stop **before** exceeding three commands; F04 should
make independent verification of restored B and normal permitted recovery more
explicit in the recovery step. Owner approval, safe fixture and physical process
recovery remain prerequisites. F02 is still `blocked_policy`; F04 is still
`blocked_readback`. Accepted for review does not authorize execution.

Validation passed: 282 backend/script, 50 frontend and 21 Python adapter tests
(353 total), plus native Electron rendering of the real F02 proposal and the
two-case comparison at wide and compact widths. All eight target container IDs,
start timestamps, restart counts and running states match the post-Docker-startup
baseline. Some services were already stopped/unhealthy; this is not a target
health claim. No disposable identity fixture remains. No plan actions or
fine-tuning ran, and model weights were unchanged.

Artifacts are retained under `output/fuxa-control-focus-v6-2026-12-17/`:
`comparison/comparison.html`, `comparison/comparison.json`, `evaluation/report.json`,
`evaluation/release-validation.json`, `evaluation/agent-review.json`, per-case
`model-input.txt`/`response.json`, test logs and `ui/verification.json`.
Response-bound review notes are versioned in
`evaluation/fuxa/v6-control-focus-review-2026-12-17.json`. Independent human review
and unseen evaluation are still pending. Reproduce the comparison with
`node scripts/compare-fuxa-control-focus.mjs` after exporting those notes and
running `node scripts/validate-fuxa-release.mjs` against the retained run folder.
