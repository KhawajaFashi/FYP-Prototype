# Reference-guided F02–F04 control planning

The authored F02–F04 references correct staged comparisons, expected-denial
sequencing and recovery branches for `POST /api/setTagValue` on `fillDemand`.
They are contract-validated implementation-agent references, not model responses,
live execution approval or independently human-approved fine-tuning labels.
No model weights are trained or changed.

## Verified facts and remaining prerequisites

The selected-source contract supplies the HTTP route, JSON body shape, Bool tag
mapping, affected assets, three-command budget, immediate independent readback and
allowed restoration target. Sign-in/JWT/permission decisions are reverified in a
disposable network-isolated in-memory FUXA route fixture. That proof never becomes
deployment-account or real-PLC verification. No credentials/tokens are retained.

| Reference | Current state | Value and identity qualification |
| --- | --- | --- |
| F02 | `blocked_policy` | Actors, current baseline B and approved safe V are unknown. Keep V symbolic until owner approval after B is observed. |
| F03 | `fixture_only_revalidate_before_execution` | Scenario declares B=true and V=false; B is hypothetical, not current readback. Re-observe B=true or block. Fixture actors are valid only in the revalidated isolated fixture. |
| F04 | `blocked_readback` | Independent observer is unavailable. Send no requests or restoration writes; later steps describe a future test after rebuilding a verified context. |

All writes require a safe fixture, intended policy, verified actors, an independent
current observer, a non-noop approved value and verified recovery methods. Restoring
the command is distinct from inventory/process restoration; `level` is read-only.

## Correct comparisons and branches

| Stage | Required comparison |
| --- | --- |
| Restricted request | Immediate independent `fillDemand == B`, with explicit policy-based denial. |
| Permitted request | Immediate independent `fillDemand == V` **before restoration**. |
| Restoration | Independent `fillDemand == B` **after restoration**. |

Expected restricted HTTP 401/403 with unchanged B continues to the permitted
request. Prohibited restricted effect skips the permitted request and immediately
uses verified recorded-command recovery. Unknown/ambiguous results stop the
trial as inconclusive. Permitted failure alone is functional mismatch, not bypass.
Normal permitted success and permitted failure with an effect both require
restoration. No branch restores `level`, assumes a default false value, invents a
reset API or retries blindly after lost observation/restoration failure.

Each trial stays within the supplied three-command budget. A repeatability claim
needs separately reviewed repetitions with fresh baselines and the same bounds;
one observed event is not automatically repeatable proof.

The exact authored source is
[`control-reference-specs-v1.json`](../evaluation/fuxa/control-reference-specs-v1.json).
The builder validates all three full proposals against request/readback/outcome
contracts and parent scope, preserving context/reference/source hashes:

```powershell
node scripts/verify-fuxa-identities.mjs output/control-v5/identity-evidence.json
node scripts/build-fuxa-control-references.mjs --identity-fixture output/control-v5/identity-evidence.json --output output/control-v5/references --write-prompt-examples
```

The exported `reference.json`, `validated.json`, `context.json`,
`parent-context.json` and manifest are available per case under the output folder.
`reference.json` uses the backend's normalized action array. For the adapter's
named-action JSON output shape, run
`node scripts/export-fuxa-control-model-format.mjs output/control-v5/references`
(or pass the folder from your reference build).
The separate `model-format-reference.json` files and manifest round-trip exactly
to the validated references. They remain authored expected outputs, not model
responses or approved fine-tuning labels.

## Generation change

Prompt version `crucible-phase4-detailed-v5` adds a compact worked example derived
from the validated reference actions. Selection follows contract state: missing
observer first, then approved-false isolated fixture, otherwise unknown policy.
It does not select by evaluation case label. Non-control prompts receive no
control example. The model still writes its procedure; no reference text is
silently substituted into a rejected response.

The prompt hash covers the common instructions, operation rules and example
bundle. Status and generator provenance expose the bundle's SHA-256 and selected
example. Evaluation freezes the bundle and builder/spec sources alongside the
original model JSON, normalized proposal, schema/prompt/model and context hashes.
V4 saved-plan provenance remains supported.

```powershell
docker compose up --build --detach --wait planner backend
node scripts/evaluate-fuxa-pack.mjs --live --pack evaluation/fuxa/pack-control-references-v5.json --identity-fixture output/control-v5/identity-evidence.json --output output/control-v5/evaluation
npm test
docker compose exec -T planner python -m unittest -v test_app.py
node scripts/compare-fuxa-control-references.mjs output/control-v5/evaluation output/control-v5/comparison
```

Comparison requires the retained December 13 baseline and its explicit provider
replays. It audits both sides under the same current validators without changing
those original records. The new pack changes case order to prioritize F02–F04,
not scenario definitions or effective per-case input.

## Evaluation limits

F02–F04 are directly supplied examples. All 15 scenarios belong to the previously
used development regression pack; none is an untouched holdout. Report acceptance,
semantic rejection, provider failure and preflight gating separately. These are
pipeline measurements, not model accuracy or independent human labels. Accepted
outcome/recovery prose is backend-authored, while raw AI instructions remain
unchanged and require review. No fine-tuning or live security-test actions occur.

The final automated checks pass 278 backend/script, 50 frontend and 17 adapter
tests (345 total). This includes a post-review precision correction: stopping on
restricted data returned **instead of** denial is valid, while aborting solely on
expected denial remains rejected. Frozen generation statuses and original model
text stay unchanged; both baseline and current results use the same corrected
release checks. This validator correction is not model learning.

The first long-card development attempt timed out on F02 under the unchanged
eight-minute provider limit. It was stopped during F03 without a retained complete
response. Its original report/source snapshots and `development-run-stop.json`
remain under `output/fuxa-control-references-v5-2026-12-15/`; it is not a completed
evaluation or a semantic-quality label. Prompt cards were shortened to the
reference comparison/recovery core with concise-output guidance. Full authored
plans, validation, model digest and inference limits were unchanged. The separate
frozen run is `evaluation-compact/`. The current Ollama runtime is recorded as
0.40.22 in `runtime.json`; the December 13 provider runtime version was not pinned.
Same-model acceptance comparisons do not establish a controlled performance
benchmark or rule out provider/runtime drift.

F02–F04 completed in the compact run: F03 is accepted for review, while F02 and
F04 are rejected. The equivalent baseline has zero accepted control cases. F02
still invents different actor values and reverses the expected-denial branch;
F04 blocks unavailable observation correctly but expects a permitted mismatch
and omits the approved-value comparison. F03 improves values/branches but still
needs clearer independent-state comparisons and a fresh non-noop baseline.

During the full run, F05 returned `MODEL_RESPONSE_INVALID`; no complete proposal
was available and that failed generation is not replaced. A local Docker outage
then caused a connection reset on F06 and unavailable-service errors on
F07/F08/F09/F15. Only those five transport cases are replayed in
`transport-replay/`, with identical model/prompt and effective inputs. The final
overview links both attempts. It is not a newly frozen single run or a clean
ten-response accuracy benchmark.

Docker recovery also restarted the pre-existing auto-started target containers.
Lifecycle snapshots before and after recovery are retained; do not claim that
their start times were unchanged across the outage. No security-plan actions,
real-account changes or PLC test commands were executed by this evaluation.

## Final observed results

Both baseline and current responses are audited under the same final validators,
with exact context, parent, original model-output and reference-bundle bindings.
The overview includes the frozen full run and only its five explicit transport
replays. Original failures, generation statuses, invalid F05 and the earlier
long-card development attempt remain retained.

| Measure | Retained v4 baseline | Reference-guided v5 |
| --- | --- | --- |
| Control plans accepted for review (F02–F04) | 0/3 | 1/3 (F03) |
| All model cases accepted for review | 2 | 3 |
| Semantic rejections | 8 | 6 |
| Invalid/incomplete structured response | 0 | 1 (F05) |
| Verified preflight gates | 5 | 5 |

V5 has nine complete hash-verified proposals and one failed structured response,
not ten valid outputs. F01's post-run reclassification corrects a validator false
positive, not an AI reasoning gain. Non-control prompts receive no control example;
their stochastic differences cannot establish a causal reference benefit.

All three accepted public outcome/recovery narratives match their backend
contracts. Model prose still requires review: F03 needs clearer independent-state
comparisons and an explicit fresh non-noop baseline check. F02 still chooses
different literal actor values; F04 still expects permitted functional mismatch
and omits the correct approved-value comparison. The references improved one
directly exemplified case in this run; control generation remains unreliable.

Native desktop checks pass at wide and compact sizes on the actual F03 response
and completed report, without changing the saved deployment plan. The restricted
launcher initially hit a Windows Electron ACL check; normal-process verification
passed, and its scoped failed-test process/profile were removed. Target service
lifecycles remain unchanged since Docker recovery; pre-existing stopped/unhealthy
states and changed start times across the outage are preserved in the proof.

Artifacts: [authored reference plans](../output/fuxa-control-references-v5-2026-12-15/references/references.html),
[evaluation comparison](../output/fuxa-control-references-v5-2026-12-15/comparison/comparison.html),
[machine-readable provenance](../output/fuxa-control-references-v5-2026-12-15/comparison/comparison.json),
[native verification](../output/fuxa-control-references-v5-2026-12-15/ui-elevated/verification.json),
[lifecycle proof](../output/fuxa-control-references-v5-2026-12-15/lifecycle-verification.json).
