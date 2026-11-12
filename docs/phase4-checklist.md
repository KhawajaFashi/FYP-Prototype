Code-aware handoff update, 6 December 2026: the implementation now consumes the
extended Phase 3 context. The November validation below is historical. Use
`npm run test:phase3:code` and `docs/phase3-code-evidence` for current end-to-end
source-aware acceptance; do not treat those older counts as the new results.

# Phase 4 AI attack planning checklist

Scope: local-model planning for the maintained FYP-1 environment. Execution is separate.

## Implemented

- [x] Consume Phase 2 asset/topology evidence and Phase 3 sourced security context.
- [x] Require fresh, complete context and preserve unknown security prerequisites.
- [x] Explicit objective, assumed origin, target scope and proposal permissions.
- [x] Build a bounded assessment-candidate set from recorded evidence.
- [x] Local Ollama inference through an isolated Python/FastAPI service.
- [x] Real model selection, ordering, dependencies, reasons and expected evidence.
- [x] No automatic rule-based fallback advertised as AI.
- [x] Strict structured output and deterministic server-side validation.
- [x] Reject unknown/duplicate references, unsupported direct paths and dependency cycles.
- [x] Exclude non-applicable advisories and avoid invented transitive attacker paths.
- [x] Deduplicate logical endpoint checks across interface aliases.
- [x] Preserve source references and record model/prompt/context provenance.
- [x] Separate immutable plan storage, history and freshness qualification.
- [x] Reject stale context changes during generation without overwriting accepted plans.
- [x] Native Electron objective/scope selection, plan review and JSON export.
- [x] Keep all steps unexecuted; block impact proposals pending later authorization/prerequisites.
- [x] No model tools, Docker socket in the planner, shell commands or execution route.
- [x] Docker Compose and desktop startup include the FastAPI service.

## Verification

- [x] Initial real Ollama smoke test generated a five-step validated proposal.
- [x] Deterministic JavaScript tests cover scope, grounding, dependency order, storage,
  failures, freshness, API constraints and escaped UI text.
- [x] Nine Python tests cover request format, missing models, truncation, tool calls,
  timeouts, body limits, local-provider constraints and absent execution routes.
- [x] Verify the installed Compose planner and its local Ollama connectivity.
- [x] Generate and review a real plan through the installed Electron app.
- [x] Verify native export and a new evidence-store instance can read the same plan.
- [x] Verify no execution, unchanged process values and preserved Phase 2/3 evidence.

Installed verification on 2026-11-30:

- 133 JavaScript regression tests passed (103 backend/scripts and 30 frontend).
- All nine Python adapter tests passed inside the installed planner container.
- All six complete Electron/live workflow checks passed with real local Ollama.
- The installed Gemma 4 12B model generated a six-step proposal in about 224 seconds.
  It passed structural grounding/scope checks and remains an unexecuted draft for review.
- Native export, a fresh evidence-store instance and preserved Phase 2/3 files were verified.
- All seven industrial services and pressure/pump/flow values were unchanged by planning.
- Planner container: UID 1000, read-only root, no capabilities, no mounts or Docker socket.

Evidence: [live workflow and generated plan](phase4-evidence/latest.json),
[Electron planning view](phase4-evidence/ai-plan.png),
[step-card view](phase4-evidence/ai-plan-steps.png) and
[compact view](phase4-evidence/ai-plan-compact.png).

The scoped Phase 4 planning prototype is implemented and tested. This is not a
claim of general attack-planning accuracy or approval to execute a generated plan.

## What remains

- Attack execution, action adapters, runtime authorization and execution-result evidence
  belong to a later phase. No Generate/Export action can execute a plan.
- The current planner supports a bounded assessment vocabulary for this lab, not
  arbitrary exploit programs, automatic credential acquisition or autonomous pivoting.
- More applications, richer knowledge coverage, additional starting-position models
  and supported action types require separately tested extensions.
- Comparative planner evaluation, repeated-run quality studies and faster/smaller-model
  benchmarks remain research work; a few successful generations do not establish
  general attack-planning accuracy.
- Natural-language rationale remains a proposal for review, not a verified finding.
