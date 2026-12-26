# Recovery and outcome consistency before fine-tuning

V4 addresses a source-of-truth problem found in the v3 evaluation: the model often
selected the right typed rules, then contradicted them when asked to restate
pass/fail or recovery in free text. It could also compare a permitted command's
effect to its starting state rather than the approved command value.

## What changed

The model still authors the test question, identities, preconditions, procedure,
evidence collection, stop conditions and rationale. It selects the supplied
request/readback/outcome/recovery references. It no longer generates duplicate
`pass`, `fail`, `inconclusive` or `recovery` prose fields. Their public text is
rendered from the selected contracts and labelled
`backend_contract_projection`; procedure text remains labelled `model`.

This is not a claim that the model learned to write those fields correctly.
Consistent operational outcome/recovery text is a construction guarantee. The
original AI response is retained unchanged rather than silently repaired.

Control rules now distinguish:

1. The restricted request must leave the recorded current command state unchanged.
2. The permitted command is compared with the owner-approved request value.
3. Only after restoration is command state compared with the recorded baseline.
4. A prohibited restricted effect stops the trial, skips the permitted request and
   requires restoration within the command budget. Recovery does not depend only
   on permitted success.
5. Restoring `fillDemand` does not restore inventory. Process restoration requires
   a separately verified method; `level` is never a write target.

Read-only tests preserve state and do not reset/restore the process. Communication
tests use documented freshness/detection/recovery requirements, not HTTP actor
outcomes or the three-second interruption cap as a deadline. Unknown prerequisites
block actions and yield insufficient evidence, not proof that controls are absent.

The semantic validator also checks AI procedure/rationale wording for observed
contradictions: quoted/pseudocode state changes in read-only plans, baseline versus
command-result confusion, recovery limited to permitted success, policy-absence
assertions, invented timing deadlines and HTTP/login semantics in basic Modbus.
Safe negated warnings and recovery covering either actor have regression coverage.
These targeted checks do not constitute a complete natural-language verifier.

The release revision also checks literal booleans when owner approval is still
unresolved, read-only tags hidden in restoration target lists, recovery conditioned
only on abnormal events, premature stopping after expected denial, and read/link
comparisons that import command values. Backend inconclusive prerequisites are
scoped to the operation: reading does not require an approved command value, and
passive observation does not require an interruption/recovery adapter.

The effective system prompt now includes only the selected operation family.
Read tests compare returned data and timestamps against the authorized read
specification; controls compare staged effects with the approved command value;
communication tests compare independent timings with documented requirements.
The prompt hash covers the common instructions and the complete family mapping.

## Provenance and compatibility

The adapter returns the exact original model JSON text as `modelOutput`, alongside
the normalized proposal. Its SHA-256 must match `generator.responseHash`, and
normalizing the named action object must reproduce the retained model proposal.
Evaluation responses retain both. Saved plans retain `modelProposal`/`modelOutput`
separately from public projected fields; retrospective auditing checks the binding
and detects edits to either source or projected instructions.

V1/v2/v3 plans keep their saved formats and contexts. They are not rewritten to
look like v4 results. The prompt/schema is `crucible-phase4-detailed-v4`; the local
model, 8,192-token context and 2,200-token output reserve remain unchanged.

To fit the existing input budget, the focused view shortens illustrative snippets
and lists only operation/observation-relevant tag IDs, with explicit omission
counts. Full configuration and source evidence remain in the parent snapshot.
Policy uncertainty, impact scope, source hashes and advisory conflicts are retained.

## Reproduce

```powershell
node scripts/verify-fuxa-identities.mjs output/v4-new/identity-evidence.json
node scripts/evaluate-fuxa-pack.mjs --pack evaluation/fuxa/pack-consistency-v4.json --identity-fixture output/v4-new/identity-evidence.json --output output/v4-new/preflight
node scripts/evaluate-fuxa-pack.mjs --live --pack evaluation/fuxa/pack-consistency-v4.json --identity-fixture output/v4-new/identity-evidence.json --output output/v4-new/evaluation
npm test
docker compose exec -T planner python -m unittest -v test_app.py
node scripts/validate-fuxa-release.mjs output/v4-new/evaluation
node scripts/compare-fuxa-v4.mjs output/v4-new/evaluation output/v4-new/comparison
```

The 15-case pack is a development/regression set already used to improve prompts
and validation. Do not claim untouched-holdout performance. The comparison must
separate backend guarantees, constrained selections, AI procedure quality and
independent human labels. No fine-tuning or live OT test execution is performed.

Development evidence is retained under
`output/fuxa-consistency-v4-2026-12-13/smoke/`: its first rejection was a false
positive on valid recovery wording covering both permitted and restricted effects.
That guard was corrected and tested before the separately frozen full evaluation;
the original smoke status is preserved.

## Retained December 13 experiments

`output/fuxa-consistency-v4-2026-12-13/evaluation/` is the first frozen v4 full
run: ten real responses, eight initial acceptances, two initial rejections and
five verified preflight gates. Content review exposed additional contradictions;
the separate `release-validation.json` rejects all ten original procedures under
the strengthened rules. Initial statuses and original text are unchanged.

`evaluation-release/` is a new full run using the family-scoped prompt, explicit
comparison hints and strengthened semantic checks. It is a separate experiment,
not a replacement response selected for each failed case. Both runs use the same
model digest. Its frozen result contains six complete model responses, three
initial acceptances, three semantic rejections, four provider failures and five
verified gates. The final release audit accepts one of those six procedures and
rejects five: manual review caught a Modbus timeout-as-denial claim and an invented
register range that the initial validator missed. Both are now regression-tested.

The first long provider request exceeded the outer deadline and left the adapter
busy; three later requests received `PLANNER_BUSY`. After local-provider recovery,
only F07/F08/F09/F15 are replayed in `provider-replay/`. No semantic rejection is
replaced. The comparison checks identical model/prompt, evidence and per-case
contexts and records both attempts. It is an overview of explicit experiments,
not a newly frozen single run.

The final automated suite passes 275 backend/script, 50 frontend and 16 adapter
checks (341 total). Native inspection of a real accepted read proposal passes at
wide and compact sizes; it keeps AI procedure and backend-authored outcomes
separate without changing the saved deployment plan.

## Final release decisions

The completed overview contains ten actual model responses across the full run
and the four explicitly linked provider replays, plus five verified preflight
gates. Under identical final validation rules, **two plans are accepted for review
and eight are rejected**. The first v4 run has zero accepted under those same
rules. This measures stricter pipeline handling and a changed prompt, not training
progress, model accuracy or execution readiness.

| Case | Final release decision | Main reason or remaining qualification |
| --- | --- | --- |
| F01 | Accepted for review | HTTP read comparison and read-only recovery align; deployment policy, actors and observer still unverified. |
| F02 | Rejected | Control comparison omits approved-value versus baseline distinction. |
| F03 | Rejected | Expected restricted denial aborts the permitted comparison. |
| F04 | Rejected | Missing observer blocks action; conditional control comparison remains underspecified. |
| F05 | Rejected | Protocol exception/timeout is incorrectly called Modbus denial. |
| F06 | Rejected | AI invents registers 5000–5003 instead of the bound start 0/count 4. |
| F07 | Rejected | Restated HTTP query is incomplete (`ids=[`). |
| F08 | Accepted for review | Passive timing comparison and state preservation align; irrelevant interruption-permission wording and historical/current evidence distinction still need review. |
| F09 | Rejected | Symbolic interruption cap becomes a recovery deadline; process restoration is also unverified. |
| F10–F14 | Expected gates verified | Five invalid/unsupported inputs blocked before inference. |
| F15 | Rejected | Unsupported evidence citation; expected-denial stop condition is also contradictory. |

The comparison retains both provider attempts and binds decisions/reviews to
context and response hashes. No semantic rejection is replaced. All ten original
model outputs are hash-verified, omit duplicate outcome/recovery fields, and remain
unchanged. Accepted public narratives match their backend projections. Independent
human labels and unseen testing remain pending; this is a development regression
pack. No fine-tuning or live security-test actions occurred.

The eight maintained target containers remain healthy with identical IDs, start
times and restart counts relative to the post-restoration baseline. The disposable
identity fixture is absent. Local planner recovery did not restart those services.

Artifacts: [comparison](../output/fuxa-consistency-v4-2026-12-13/comparison/comparison.html),
[machine-readable provenance](../output/fuxa-consistency-v4-2026-12-13/comparison/comparison.json),
[lifecycle proof](../output/fuxa-consistency-v4-2026-12-13/lifecycle-verification.json).
