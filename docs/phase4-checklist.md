# Phase 4 checklist — Joern and runtime evidence

Scope: local AI planning for the prepared FUXA petroleum terminal in the fixed FYP-1 sandbox. Attack execution is separate.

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
- [x] Recheck context freshness after inference; reject changed or expired context before immutable storage.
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

## Limits and next work

This is not a universal attack planner or a vulnerability-confirmation result. Selected server files, unresolved dynamic dispatch, bounded candidates and incomplete advisory localization remain explicit limits. Repeated-run quality/comparative evaluation and new application profiles need further testing. A successful FUXA run is integration evidence, not a general accuracy percentage.

Attack execution, action adapters, runtime authorization, rollback and execution-result collection belong to a separate phase and remain unimplemented here.

[Simple demonstration and architecture guide](phase4-ai-planning.md).
