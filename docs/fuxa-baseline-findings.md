# FUXA baseline findings — 11 December 2026

The model now produces application-specific procedures rather than only review
suggestions. It uses named FUXA routes/tags, bounded Modbus reads, link identifiers,
baseline collection and restoration. The evaluation also shows that detailed
prose is not yet a reliable test specification. Structural acceptance leaves
substantial semantic gaps.

## Findings that change the implementation priority

| Finding | Observed examples | Next change |
|---|---|---|
| Paired requests can test different things | F02/F04 use false for the restricted identity and true for the permitted identity. Read cases describe negative outcomes without a negative request. | Represent each request and comparison payload explicitly; require the same operation/value and separate identity/origin observations. |
| Missing evidence becomes a verdict | F01 mixes inconclusive with pass; F02/F04/F07 accept 5xx as rejection; F09 mixes missing baseline with failure. | Represent prerequisite status and outcome rules separately; request/protocol failure cannot prove a working security control. |
| Identity evidence remains insufficient | F05 calls an origin a verified permitted identity using configuration that explicitly says unknown. | Supply owner-reviewed policy, effective authentication/session settings and verified origin/account permissions. Source guards do not establish accounts. |
| Observation limits become invented requirements | F09 turns the three-second interruption bound into detection/recovery deadlines. | Keep action bounds separate from documented acceptance thresholds and retain unknown thresholds as blockers. |
| Read-only scope leaks into recovery prose | F05 suggests restoring telemetry; F08 suggests resetTrip. | Validate the complete plan, including recovery, against allowed operation types and verified restoration mappings. |
| Relevant uncertainty can be ignored | F07 omits the supplied vendor applicability conflict. | Require explicit treatment of relevant unresolved conditions; a citation alone does not establish evidence use. |
| Harness and flags can be wrong | F03's added fact was not citable; F06 did not expose passive absence to the model; F08's account flag misread explicit negation. | Repair and separately rerun fixtures, preserve original records and review false positives before interpreting model results. |

## Phases 1–3 work already completed

The pipeline now retains independent PLC/FUXA command agreement, typed command
bindings and divisors, source-confirmed route/request contracts, bounded discovery
coverage and explicit identity/baseline uncertainty. Missing paths, unverified
source, missing typed control mappings and incomplete affected scope reject before
inference. The richer context retains these facts within the existing model input
limit by removing duplicated decision rules.

The remaining highest-priority depth work is a verified policy/identity fixture,
end-to-end operation/readback mappings, and a safe process/recovery contract. See
[the depth review](phase-depth-review.md) for the implementation backlog and limits.

## Evidence and interpretation

The original run completed all 15 scenarios: ten real local-model requests and
five verified preflight gates. Five proposals passed structural checks and five
were rejected. F03's rejection includes a fixture citation-whitelist defect;
F06's original response does not test explicit passive absence because of the
projection defect. The accepted proposals also require content revisions.
These counts describe automated handling, not accuracy.

The separately repaired F03 replay reaches a genuine model-content rejection:
it cites the now-allowed hypothetical fact, but hardcodes true despite the
fixture-approved false value, omits immediate per-request readback, and gives an
invalid GET query shape. It is not relabelled as a successful fix to model quality.

The repaired F06 replay passes structural checks but still omits a restricted-origin
request and does not discuss the now-explicit absence of passive observations.
It also treats a historical command value as the expected current baseline.
Its evidence projection is fixed; those remaining planning issues are preserved.

- [Original 15-case report](../output/fuxa-evaluation-2026-12-11-live/report.html)
- [Response-bound agent review of every case](../output/fuxa-evaluation-2026-12-11-live/agent-review.json)
- [Separately labelled repaired-fixture replay](../output/fuxa-evaluation-2026-12-11-repaired/report.html)
- [Response-bound review of the repaired replay](../output/fuxa-evaluation-2026-12-11-repaired/agent-review.json)
- [Pack, scenarios and reproduction commands](fuxa-evaluation-pack.md)
- [Reviewed correction of the earlier control plan](../evaluation/fuxa/references/control-authorization-reviewed.json)
- [Native report and saved-plan review verification](../output/fuxa-evaluation-ui/verification.json)

Original model outputs and failures remain unchanged. The reviewed reference is
agent-authored, not relabelled AI output. These findings are implementation-agent
judgments; independent human ratings remain pending. No attack procedure was
executed, no model was fine-tuned, and no planning-accuracy percentage is inferred.
Keep evaluation scenarios separate from future training and unseen test data.

Regression verification passed 250 backend/script tests, 47 frontend tests and
14 Python adapter tests. Native checks verified saved-plan review notes, report
rendering, compact layout and absence of renderer errors. Raw logs are retained
under `output/phase-depth-2026-12-11/`.

Across the original run and two repaired-case replays, twelve real requests used
the same local model and detailed prompt. All eight maintained sandbox service
IDs, start times and restart counts remained unchanged from the post-restoration
baseline. [Lifecycle verification](../output/phase-depth-2026-12-11/lifecycle-verification.json).
