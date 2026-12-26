# Phase 4 baseline: detailed security-test specifications

CRUCIBLE now requests a detailed conditional test specification from the installed
local model for supported operations in the maintained FUXA petroleum-terminal lab.
No fine-tuning is required. This changes the evidence handoff and output contract,
not just the selected model or the wording of the previous review suggestions.

## Workflow

1. Open the sandbox's **AI planning** workspace.
2. Choose **Refresh Analysis and plan**, an objective, origin and permitted targets.
3. Generate. Discovery, verified source analysis and security matching run first.
4. The backend builds the existing auditable parent context, then retrieves a
   smaller operation-specific package from the original saved knowledge/source
   evidence. It includes concrete operation bounds, source locations, selected
   Joern facts, configuration, observed reachability and unresolved prerequisites.
5. The local model generates a conditional procedure with citations, explicit
   expected outcomes and recovery. The backend validates it and rechecks source
   and deployment freshness before saving.
6. Review **Procedure**, **Outcomes**, **Preconditions**, and **References**.
   Export JSON retains the full detailed context and specification.

The laptop baseline retrieves **one focused operation per generation**; other
candidates remain disclosed as omissions. This is not exhaustive coverage of all
selected assets. Historical plans keep their original format. If no supported
operation profile is available, the existing assessment proposal format remains;
CRUCIBLE does not invent a detailed application integration.

## Supported operations

| Objective / setting | Focused operation |
| --- | --- |
| Attack surface | FUXA `GET /api/getTagValue` for the prepared `level` tag when a direct origin-specific path is recorded |
| Control authorization, read-only | Bounded Modbus function-3 reads using the observed unit, start and register count |
| Control authorization, parameter proposals enabled | Verified FUXA `POST /api/setTagValue` and stored `fillDemand` binding; affected application, conduit, controller and process must all be in scope |
| Optional direct Modbus parameter proposal | Prepared coil binding, with address-convention verification still required |
| Communication resilience, read-only | Bounded observation of one industrial link and data freshness; no interruption |
| Communication resilience, failure proposals enabled | One link-specific recovery proposal with a three-second maximum interruption and mandatory restoration |

These bounds are declared lab choices. Source routes and request shapes come from
the selected maintained server files; tag bindings come from stored configuration.
They do not establish current actor permission or a complete runtime call chain.
The optional control/failure settings authorize proposals only, never execution.

## Specification and validation

Every detailed test contains a specific question, test identity, preconditions,
ordered procedure, pass/fail/inconclusive criteria, evidence collection, stop
conditions, recovery and rationale. Each procedure entry has a typed action and
recorded evidence references. Endpoint, tag/register ranges, affected assets and
impact bounds are backend metadata, not model-selected executable parameters.

The FUXA control specification has separate restricted and permitted request
entries. The restricted case precedes the permitted case so a permitted write
does not mask a prohibited effect. Each request records its own response and
independent `fillDemand` readback. The three-command budget includes restoration;
the read-only `level` tag is supporting process evidence, not a write target.

The validator rejects foreign/duplicate operations, invented citation IDs,
unsupported or omitted procedure actions, active operations before baseline/policy
checks, missing restoration, indistinguishable outcomes and completed-attack
claims. Existing candidate, direct-path, permission and affected-scope validation
also runs. Context checksums bind the focused package to the full parent context.
Saved-plan evaluation revalidates the detailed specification and detects altered
operation metadata. Old plan records remain readable and evaluable.

The provider schema requires a named entry for every supported procedure action.
The adapter converts those entries to the backend-declared ordered array; the AI
writes the individual instructions, not the authoritative action order or bounds.
The control contract permits at most three requests including restoration: one
per defined permitted/restricted identity and one restoration command.

Decision rules are supplied as a cited fact. Unknown policy means missing evidence,
not that the policy or control does not exist. An established policy-prohibited
success can support a failure; missing policy, transport/5xx errors or absent
readback are inconclusive. Recovery must restore the recorded baseline rather
than assuming `fillDemand=false` or a particular tank level. Targeted validation
guards reject the observed policy-absence and server-error-as-pass mistakes;
they are not a complete natural-language correctness checker.

All detailed tests remain `blocked_pending_prerequisites`, `not_executed`, with
`executionApproved: false`. Intended access policy and actual test identities are
explicitly unresolved; successful reads alone cannot establish unauthorized access.
Natural-language correctness and practical usefulness still need human review.
The model can still write a poor instruction inside a structurally valid field.

## Model window

Detailed inference now uses `crucible-phase4-detailed-v3`, the existing 8,192-token
window, thinking disabled, and a 2,200-token output reserve. The focused evidence
is capped at 13,500 UTF-8 JSON bytes; required uncertainty is not silently deleted.
Actual provider token counts must leave the full output reserve plus 300 tokens.
The previous assessment format retains its original prompt and 1,000-token reserve.

## Verification commands

```powershell
npm test
docker compose exec -T planner python -m unittest -v test_app.py
node scripts/verify-detailed-planning.mjs <sandbox-UUID> output/detailed-planning-baseline/control
```

The last command refreshes evidence and requests a real detailed FUXA control
proposal with parameter proposals enabled. It never executes the procedure.
Use a new output directory to retain multiple attempts. Ordinary read-only live
evaluations can still use `scripts/evaluate-phase4.mjs`.

## Remaining work

Broader operation profiles, deeper request/session modeling, verified access
policies, human-reviewed quality datasets and controlled model comparisons remain
further work. Fine-tuning can follow measured baseline results. Phase 5 action
adapters, actual execution authorization, execution evidence and runtime recovery
are separate work; no executor is connected by this change.

## Recorded baseline acceptance

The retained real Qwen3.5-4B run generated one seven-action control test in
262.358 seconds of inference, with 4,526 input tokens and 1,275 output tokens.
Freshness/source revalidation passed. The native workspace displayed the
procedure, outcomes, preconditions and references; native export retained the
complete detailed package, and compact rendering had no horizontal overflow or
renderer errors. All eight maintained sandbox container IDs, start times and
restart counts remained unchanged.

Verification passed 236 backend/script tests, 47 frontend tests and 14 Python
adapter tests. The final paired-request/freshness subset passed all 34 checks.
Earlier incomplete or lower-quality attempts remain separate; these different
revisions are not a controlled model comparison.

[Accepted specification](../output/detailed-planning-baseline/control-paired-identities/plan.json) ·
[Native export](../output/detailed-planning-baseline/exported-plan.json) ·
[Agent review and remaining issues](../output/detailed-planning-baseline/review.json).

The example still includes a model-proposed scheduler/external-actor prerequisite
that is not established by its cited condition. Named example roles are not
discovered accounts. Confirm the bounded value against the actual baseline,
preserve per-identity readback, and distinguish a functional mismatch from an
authorization vulnerability. These are review items for the baseline, not hidden
claims of perfect planning or a measured accuracy score.

## Evaluation and assumption review — 11 December 2026

The preceding acceptance records the earlier v1 baseline. It is retained unchanged.
The current v2 prompt requires immediate per-identity readback and excludes invented
account/scheduler assumptions. Source-derived route/request contracts, typed tag
bindings and historical command observations now feed planning; missing mappings,
paths or affected scope reject before inference. Decision rules are stored once
as a cited evidence fact to keep the richer context within the same input budget.

See [the 15-case pack](fuxa-evaluation-pack.md) and
[the Phases 1–3 depth review](phase-depth-review.md). Structural acceptance still
does not establish correctness: the pack retains cases with plausible but
unsupported identities, inconsistent paired payloads and contradictory outcomes.
The agent-reviewed reference is labelled separately from the original model result.

## Verified fixture and typed contract revision

V3 adds isolated FUXA identity verification and binds each proposed actor request
to a canonical request and immediate independent readback. The backend supplies
exact wire contracts; the model selects references and writes the test narrative.
Exports and native inspection explicitly distinguish those sources. Read-only
recovery cannot become a reset, functional mismatch is separate from prohibited
success, and evidence/prerequisite classifications remain typed.

HTTP denial uses explicit 401/403. Basic Modbus uses documented origins and
corroborated enforcement evidence, with no HTTP status oracle or invented login.
Communication acceptance thresholds remain separate from interruption duration.

See [verified policy/identity fixtures and contract scope](fuxa-policy-contracts.md).
The identities are verified in a disposable route-integration fixture, not as
accounts on the existing petroleum demo; real-PLC effects and deployed account
permissions remain separately unverified. Original v1/v2 saved plans remain
auditable against their retained contexts.
