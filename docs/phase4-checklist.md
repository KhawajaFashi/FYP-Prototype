# Phase 4 checklist — Joern and runtime evidence

Scope: local AI planning for the prepared FUXA petroleum terminal in the fixed FYP-1 sandbox. Attack execution is separate.

## Workflow and broad-scope correction — 8 December 2026

- [x] Reproduce the reported 22,158-byte six-asset input failure.
- [x] Fit all six maintained assets for each default objective without increasing the model window or dropping relevant unknown conditions and exclusions.
- [x] Retain software identity/version/provenance through lossless shared definitions; restore shared candidate origin before validation.
- [x] Add Analysis -> **Plan security tests** and explicit **Refresh Analysis and plan** / **Use current Analysis** modes.
- [x] Preserve selected scope, reject stale reuse and partial refresh, prevent duplicate clicks and stop later stages when the dialog closes during refresh.
- [x] Collapse previous results and distinguish a failed new request from a saved old proposal.
- [x] Add two broad-context tests and five orchestration tests; focused planning tests and the updated Python adapter pass; additional tests cover snapshot-only acceptance and mutation rejection.
- [x] Time-only expiry during inference may retain an explicitly historical snapshot proposal after matching source/deployment/discovery/catalog revalidation; all real mutations or unavailable checks still reject it. New tests verify both branches.
- [x] All three real native acceptance checks passed for the default six-asset attack-surface scope: full workflow, generated proposal and export/lifecycle preservation.
- [x] All 15 native UI checks passed using labelled mock fixtures, including both workflow options, duplicate clicks, partial failure, stale reuse and synchronization back to Analysis.

Latest real result: Gemma 4 12B generated three read-access proposals in 363.63 seconds, using 6,553 actual prompt tokens and 370 output tokens. The context was 17,341 bytes. All eight sandbox container identities/start times/restart counts were unchanged. Because the observations aged during inference, the plan is explicitly **snapshot_based**, never current evidence or execution approval.

Manual review found one unsupported model rationale asserting that a known vulnerability exists. Saved security evidence does not establish that claim. The interface labels AI rationale as unverified and warns on this wording; the original model text remains in the immutable plan for audit. Scope/schema/workflow acceptance does not validate every natural-language assertion or general planning accuracy. See [review notes](planning-workflow-evidence/live/review.json).

Long model requests now use a bounded native HTTP transport in both Node and Electron main, avoiding an additional fetch header deadline. Normal API requests retain their original transport. Deadline and delayed-response tests passed.

The 7 December live result below remains valid historical evidence for three-target control-authorization planning. It did not verify the broad six-target selection shown in the user's screenshot. Current workflow evidence is saved separately in [planning-workflow-evidence/live](planning-workflow-evidence/live/workflow.json).

## Inline planning workspace — 8 December 2026

- [x] Analysis shortcut and sidebar navigate to the same inline AI planning workspace, without a second dialog.
- [x] Compact Setup, Plan and Evidence views; advanced controls and technical provenance shown on request.
- [x] One selected-step inspector for overview, prerequisites and references.
- [x] Drafts and in-flight work preserved through sidebar navigation and background status refreshes.
- [x] 44 frontend regressions, 17 labelled mock native UI checks and three live saved-plan inspection/export checks passed.

[Workspace guide](planning-workspace.md) · [Mock interaction evidence](planning-inline-evidence/mock-workflow.json) · [Live read-only evidence](planning-inline-evidence/live/workflow.json). No new inference, discovery or deployment was needed for this UI-only acceptance.

## Workspace refresh correction

- [x] Background list refreshes patch runtime indicators without rebuilding the open workspace.
- [x] Plan inspector scroll, focus and selected step survive refresh; Overview, Services and Analysis panel scroll is preserved.
- [x] Saved plans show generation timestamps instead of time-based expiry badges/banners.
- [x] Backend evidence checks and exported provenance remain intact.
- [x] All 20 native UI checks passed, including the dedicated background-refresh and timestamp regressions.

[Refresh regression evidence](workspace-refresh-evidence/mock-workflow.json).

## Evidence handoff

- [x] Consume fresh Phase 2 Nmap/Zeek facts and Phase 3 reviewed security knowledge.
- [x] Include Joern engine/version/image identity, source snapshot identity, matching file hashes, CPG node IDs and actual sampled CALL/AST/REF witnesses.
- [x] Validate source identity, evidence checksum, file hashes and edge endpoints before inference. Missing or mismatched Joern context requires rebuilding Analysis.
- [x] Keep reviewed source locations distinct from proven complete call chains, actor permission and runtime execution.
- [x] Keep active origin-specific reachability distinct from observed normal traffic and configured links. No transitive attacker access is inferred.
- [x] Preserve relevant unknown conditions, publisher-version conflicts and excluded advisory IDs; disclose objective-specific omissions.
- [x] Bound context for the local model; reject oversized prompts instead of silently dropping necessary uncertainty.

## Planning and scope

- [x] Explicit objective, assumed origin, permitted targets and optional impact-proposal permissions.
- [x] Preserve a separate assumed origin in context even when it is not a permitted target.
- [x] Backend-generated allowed candidates; real local Ollama selection, ordering, dependencies and concise explanations.
- [x] Reject arbitrary assets, candidate IDs, commands/payloads, duplicate references, invalid dependencies, unsupported direct paths and unapproved impact proposals.
- [x] Retain authoritative prerequisites and references even when model prose omits them.
- [x] Reject explicit completed-attack/finding claims in title, summary, limitations and steps. Natural-language accuracy still needs review.
- [x] Bind response to request/context and record model digest, response hash, token counts and duration.
- [x] Recheck source, deployment and catalog after inference; reject changed or unverifiable evidence. Clock-only expiry can retain a permanently snapshot-qualified historical proposal.
- [x] Explicit errors for unavailable models, malformed responses and budget failures; no fake AI fallback.

## Execution boundary

- [x] Every accepted result is a proposal for review, with executionApproved false and all steps not_executed.
- [x] Optional parameter/disruption proposals remain blocked pending prerequisites and separate execution authorization.
- [x] No executor, execution route, model tools, shell/payload field or planner Docker socket.
- [x] Native Electron plan review and JSON export.

## Current verification — 7 December 2026

Final live verification results are recorded in [workflow.json](phase4-joern-evidence/workflow.json). Use this revision's evidence rather than the earlier November or pre-Joern demonstrations.

- [x] Full JavaScript regression suite passed, including six new Joern/scope/integrity tests.
- [x] All 12 Python adapter tests passed in the installed planner container.
- [x] Deterministic tests cover all three objectives, unknowns, omitted context, altered witnesses/hashes, foreign assets, scope, optional permissions, stale context, invalid model output and absent execution routes.
- [x] Real native Analysis -> local model -> validated proposal -> JSON export acceptance.
- [x] Live sandbox lifecycle and process-control preservation checked.

All four final native workflow checks passed: Analysis, evidence/scope preflight, real model generation plus export, and lifecycle preservation. The accepted proposal has three unexecuted steps (one read-access assessment and two evidence reviews), 6,506 actual input tokens, 361 output tokens, and approximately 248 seconds of model inference. All eight sandbox container identities/start times/restart counts remained unchanged. The recorded tank level, flows, pump states, automatic mode and trip state were unchanged; the scan counter continued advancing.

Evidence: [accepted plan and exact context](phase4-joern-evidence/plan.json), [native planning screen](phase4-joern-evidence/plan.png), [post-run integrity and review](phase4-joern-evidence/review.json), and [installed planner isolation](phase4-joern-evidence/planner-isolation.json). The scoped FUXA Phase 4 planning integration has passed acceptance. This does not approve any action for execution.

The model's broad wording about PLC reachability must be read against the authoritative origin-specific paths: it does not establish a direct FUXA-to-PLC path. The PLC step is evidence review only; its expected write-support evidence is not permission to send a write. The backend retains the unknown prerequisites. These are human-review qualifications, not claims of flawless model reasoning.

The first real attempt correctly rejected a 7,002-token input that left insufficient reserved output capacity. [Initial rejection evidence](phase4-joern-evidence/initial-budget-rejection/workflow.json) is retained. The revised reducer caps estimated input at 5,800 tokens / 17,400 UTF-8 bytes, reduces duplicated supporting examples and configuration-hash details, and retains required uncertainty. Actual provider tokens remain authoritative.

A second attempt passed model-output validation but expired before final acceptance and was rejected without storing a current plan. [Freshness-rejection evidence](phase4-joern-evidence/freshness-rejection/workflow.json) is retained. The final workflow starts inference immediately after fresh Analysis, before lengthy screen inspection; the five-minute expiry policy was not relaxed. For a demonstration, refresh Analysis immediately before generating. If inference is too slow or context changes, refresh and retry; do not bypass the freshness rejection.

## Runtime/error handling

Local Gemma inference can exceed five minutes on this laptop. The adapter now has an eight-minute bound, Node waits 8.5 minutes and Electron waits nine minutes. Known model/provider errors have safe, actionable messages instead of a generic backend-failure message. These timeouts do not approve execution or make old network observations current.

The full JavaScript regression run passed 188 backend/script and 44 frontend tests. The targeted timeout/error and workflow checks passed after the timeout correction. The Python adapter's 12 tests are also run against the installed service. Mock UI results are [labelled separately](planning-workflow-evidence/mock/mock-workflow.json); they are not real inference or new industrial-discovery evidence.

## Limits and next work

This is not a universal attack planner or a vulnerability-confirmation result. Selected server files, unresolved dynamic dispatch, bounded candidates and incomplete advisory localization remain explicit limits. Repeated-run quality/comparative evaluation and new application profiles need further testing. A successful FUXA run is integration evidence, not a general accuracy percentage.

Attack execution, action adapters, runtime authorization, rollback and execution-result collection belong to a separate phase and remain unimplemented here.

[Simple demonstration and architecture guide](phase4-ai-planning.md).


## Recovery-v4 source verification repair (9 December 2026)

- [x] Preserve source-verification failure in planning instead of recommending another refresh; incomplete refreshed evidence directs to Analysis > Evidence. Regression guards retain rejection of unreviewed images and changed files.
- [x] Full regression suite: 192 backend/script and 46 frontend tests passed.

Evidence: `source-verification-evidence/recovery-v4/`.

- [x] Live native Refresh Analysis and plan generated, validated, saved and exported a real six-target proposal; all eight sandbox services unchanged.


## Evaluation layer (10 December 2026)

- [x] Add a default offline audit of retained real plans, plus explicitly requested local live evaluation.
- [x] Recheck context/provenance, authoritative prerequisites and references, candidate validation, graph citations and provider budget.
- [x] Separate structural validation from model-claim flags and pending human judgement.
- [x] Show missing objective runs without an accuracy or exhaustive-coverage claim.
- [x] Deduplicate exports and detect conflicting copies of a saved run.
- [x] Serialize all three objectives/repetitions, retain failed attempts and reject reused or mismatched plan returns.
- [x] Add readable HTML/JSON reports and verify claim/evidence sections and compact layout in a native viewer.
- [x] Preserve the default 2 MiB planning-response bound; use a separate capped 16 MiB Analysis allowance in the evaluator.

See [evaluation commands, scope and limits](phase4-evaluation.md) and [historical report](phase4-evaluation-evidence/baseline-2026-12-10/report.html). New real resilience acceptance and final regression totals are recorded separately below when complete.

- [x] Real evaluation exposed generic candidate ordering dropping resilience link reviews; prioritize scoped dependency reviews for this objective.
- [x] Preserve all five maintained industrial links in the bounded resilience prompt without introducing direct attacker paths.
- [x] Distinguish resilience candidate gaps from model selection gaps in human-review flags.
- [x] Final deterministic suite: 228 backend/script + 46 frontend tests passed (274 total).


### Final real-model evaluation acceptance (10 December 2026)

- [x] Corrected real Gemma run selected five link-dependency reviews and one evidence review; all six steps remain unexecuted.
- [x] 17,087-byte context, 6,458 actual prompt tokens, 583 output tokens, 341.181 seconds inference.
- [x] Source/deployment revalidation passed; clock-aged observations remain snapshot-qualified in saved provenance.
- [x] All eight sandbox IDs, start times and restart counts stayed unchanged after service startup and throughout evaluation.
- [x] Combined report: five real saved plans across all three objectives; five automated passes, two human-review flags, zero human accuracy ratings.
- [x] Retain one failed transport attempt, the accepted generic-read resilience result, and the corrected dependency-focused result separately.
- [x] Native combined-report checks passed: review flags, expandable step evidence, compact layout and renderer errors.

[Combined report](phase4-evaluation-evidence/combined-2026-12-10/report.html) | [Live acceptance](phase4-evaluation-evidence/combined-2026-12-10/acceptance.json) | [Regression evidence](phase4-evaluation-evidence/verification.json).

This establishes the evaluator and maintained resilience-priority correction, not universal accuracy or controlled repeatability. Human factual/usefulness review and a controlled comparative study remain open work.
