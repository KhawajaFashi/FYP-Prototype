# Phase 4: evaluating AI planning

Phase 4 now has a repeatable evaluation command and a standalone HTML/JSON report. The purpose is to distinguish a plan that passes structural checks from one whose factual claims and usefulness have actually been reviewed.

## What was added and why

The existing planner already validates candidates, scope, direct paths, proposal permissions, dependencies and source/deployment freshness. Those checks do not establish that every model sentence is correct. A real saved proposal passed them while claiming that a known vulnerability exists. The evaluator reproduces that distinction: it passes the plan's recorded structural checks and flags the sentence for human review.

Each plan review shows automated check results, model/token/duration provenance, selection counts, unknown conditions, exclusions, omitted code regions, and the authoritative prerequisites and references for every step. A separate human review checklist covers factual grounding, objective usefulness, dependency quality and whether expected evidence can demonstrate either a working control or a weakness.

There is no overall accuracy percentage. Selecting two of six permitted targets is a descriptive count, not proof of complete coverage. A successful request is not a vulnerability finding or an execution authorization.

## Audit existing real plans without running the model

```powershell
npm run evaluate:phase4
```

The default command audits three retained real-model plans. It does not contact Docker, the backend, Ollama or sandbox targets. It also builds historical context preflights for all three objectives from retained knowledge. A context preflight is not a new inference or proof that today's deployment is current.

Choose other saved plans explicitly:

```powershell
npm run evaluate:phase4 -- --plan docs/phase4-joern-evidence/plan.json --plan docs/planning-workflow-evidence/live/plan.json
```

Use `--knowledge path.json` for a different preflight input and `--output directory` for a chosen report directory. Defaults create a unique directory under `docs/phase4-evaluation-evidence/`. Inputs have a 2 MiB bound and the corpus is limited to 100 input paths. Duplicate exports of the same saved run count once. Contradictory copies fail consistency checks rather than inflating the corpus.

## Run new local-model evaluations

Start Docker, CRUCIBLE's backend/planner, the maintained sandbox and local Ollama first. Live mode is explicit:

```powershell
npm run evaluate:phase4 -- --live --sandbox <UUID> --runs 2
```

This runs all three objectives twice, in sequence. Each attempt refreshes discovery, source analysis and security knowledge before requesting a proposal. Local inference can take several minutes per attempt. Both impact-proposal permissions are off. The evaluator accepts only the local backend; its client allows only discovery, source analysis, knowledge construction and plan generation routes. It has no control or execution route.

To evaluate just one objective:

```powershell
npm run evaluate:phase4 -- --live --sandbox <UUID> --runs 1 --objectives communication_resilience
```

Valid objective identifiers are `attack_surface`, `control_authorization` and `communication_resilience`. Repetitions are bounded to 1–5 per objective. The runner preserves every attempt and checkpoints before/after stages. Failed discovery, source mismatch, model timeout and rejected responses stay in the report. They are not omitted from reported attempt counts. A returned plan must match this attempt's sandbox, objective, knowledge run, discovery run and expected context hash. Reused plan IDs are rejected as new attempts.

Live mode saves ordinary validated plans through the existing backend; it also writes each attempt's knowledge and plan into its evidence folder. It does not overwrite earlier immutable backend plans. The Analysis response has a separate bounded 16 MiB transport allowance because a Joern graph can exceed the existing 2 MiB planning-response limit. The default planning limit remains 2 MiB, with the original timeout and response restrictions intact.

## How automated review works

The evaluator rechecks the saved context checksum, request/provenance bindings, candidate/schema/dependency validation, direct reachability and permissions. It reconstructs each step's authoritative metadata and compares actions, targets, origins, affected assets, prerequisites, references, readiness and execution status. It also checks recorded Joern/source identities, sampled graph endpoints, file hashes and local-model/token metadata.

This is an audit of saved evidence. It does not independently re-observe the deployment or prove that a recorded digest came from a trusted party. A sampled subgraph cannot reproduce its complete parent graph checksum; that limit is explicitly reported. Likewise, responseHash is retained provenance: raw model response bytes are not available here for independent rehashing.

Review flags detect some categorical security assertions, repeated rationales, and resilience-objective candidate/selection gaps. They are deliberately separate from structural pass/fail. They can miss unsupported claims or flag wording that turns out to be justified. A plan with no phrase flags still requires human review. The report never marks a human review complete automatically.

## Reading the evidence

The initial [historical baseline](phase4-evaluation-evidence/baseline-2026-12-10/report.html) contains three distinct real saved plans: two attack-surface records and one control-authorization record. All pass retrospective automated checks; one has an assertion-review flag. At that baseline, resilience inference is explicitly `not_evaluated`. All three historical objective context preflights pass construction/budget checks.

The first new resilience attempt is retained under `live-resilience-2026-12-10/`: it stopped at source-analysis response transport before inference. Its graph response exposed the size-bound mismatch, which was then fixed. The corrected attempt is recorded separately under `live-resilience-2026-12-10-retry-1/`.

Historical runs with different scopes, contexts and dates do not constitute a controlled repeated-run study. Factual accuracy ratings, useful-plan quality, controlled repeated comparisons and additional application profiles remain further work. This evaluator supplies the records and review structure needed to perform that work honestly.


## Resilience candidate correction found by evaluation

The first accepted resilience proposal was structurally valid but selected only general evidence/read-access checks. Evaluation of its exact context showed that the generic candidate-priority order had dropped every link review during reduction to six candidates. This is an objective-fit defect, not proof of an unsafe executed action.

The reducer now prioritizes `review_link_dependency` for communication resilience. On the maintained six-asset snapshot, all five scoped industrial link reviews survive in a 17,087-byte context, under the unchanged 17,400-byte limit. The direct-path rules are unchanged; a chain through the Modbus conduit still does not establish direct FUXA-to-PLC access. Other objectives retain their existing candidate order.

The evaluator flags missing dependency candidates separately from available dependency candidates that the model did not select. These are human-review flags, not factual correctness scores. The before-fix real proposal is retained in the evidence alongside the corrected run, so the comparison does not conceal the original weakness. These different planner revisions are not presented as a controlled repeatability study.


## Final acceptance on 10 December 2026

The [combined report](phase4-evaluation-evidence/combined-2026-12-10/report.html) audits five unique real saved plans: two attack-surface, one control-authorization and two resilience proposals from before/after the candidate-priority correction. All five pass automated saved-evidence checks; two carry human-review flags (an assertion in an older attack-surface plan and the missing dependency candidates in the older resilience plan). No human accuracy ratings have been inferred.

The corrected real local-model run selected all five retained dependency reviews and one evidence review. It used 6,458 actual prompt tokens and 583 output tokens in approximately 341 seconds, with a 17,087-byte context. Source/deployment revalidation passed; observations aged during inference and the saved proposal retains snapshot-based provenance. This qualification is not an execution approval.

All eight sandbox container identities, start times and restart counts remained unchanged throughout the evaluation after local services were started. The earlier transport failure remains an explicit failed attempt. The complete suite passed 228 backend/script and 46 frontend tests (274 total). Native report inspection verified review flags, expandable evidence, compact layout and no renderer errors. See [acceptance.json](phase4-evaluation-evidence/combined-2026-12-10/acceptance.json) and [verification.json](phase4-evaluation-evidence/verification.json).
