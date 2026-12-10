# Phase 3 — Joern acceptance (current)

7 December 2026. The current source graph engine is **Joern 4.0.702**.
The Acorn graph implementation recorded below is historical and has been removed
from the production analysis path. Acorn remains only for safe settings parsing
and sanitizing bounded code excerpts. AI planning is a separate phase and was not
run as part of this Joern acceptance.

- [x] Pin the official Joern container by immutable digest and record tool/runner identity.
- [x] Replace custom AST call-graph construction with real Joern CPG generation.
- [x] Preserve Joern node IDs, source hashes/locations and CALL/AST/REF witnesses.
- [x] Keep unresolved external/dynamic targets explicit; do not invent same-name call edges.
- [x] Retain the full CPG artifact and its SHA-256 locally; expose a bounded UI projection.
- [x] Retain matching-source verification and Docker/Nmap/Zeek runtime correlations.
- [x] Cache by source/tool/runner identity; verify cached graph and CPG hashes.
- [x] Run Joern on demand, offline, non-root, without host mounts or application execution.
- [x] Bound analysis to two CPU cores, 4 GiB container memory and a 240-second job timeout.
- [x] Record CPU, elapsed time and cgroup peak memory; remove the labelled job after completion/failure.
- [x] Verify all four FUXA focused code views against actual Joern output.
- [x] Complete installed native Phase 3 acceptance on the existing uploaded FUXA.
- [x] Complete final installed regression checks after the engine-freshness refinement: 178 backend/scripts plus 38 frontend checks (216 total).

The isolated service acceptance measured **48.43 seconds** end to end
(42.32 seconds inside the job), **74.50 CPU core-seconds**,
and **1224.8 MiB peak container memory**.
Average CPU was 176.0% of one core (about 88.0% of the two-core cap).
An unchanged graph loaded in **0.047 seconds** with zero Docker calls.
This cache time excludes separate runtime-evidence verification and desktop/API overhead.
The installed native workflow has its own measurements in the evidence directory.

Installed acceptance passed all **five workflow checks**, including native graph
inspection, cached re-analysis, sanitized retrieval, context rebuild and export.
The first installed cold analysis request took **34.54 seconds**;
its job used **50.17 CPU core-seconds** and peaked at
**1221.8 MiB**. The final native cached analysis
request took **4.87 seconds**, including runtime verification
and UI/API overhead. The sandbox container IDs, start times and restart counts
were unchanged. No Joern helper remained, and no AI model or attack ran.
First cold results are preserved in `phase3-joern-evidence/initial-installed`;
`workflow.json` records the final cache-backed acceptance after freshness checks.

Source scope is eleven selected FUXA JavaScript files plus package metadata,
not all client/dependency code. Joern produced 29,552 CPG nodes and 221,061
relationships; the UI projection contains 1,691 nodes and 2,153 relationships.
These counts are scope statistics, not a claim of analysis completeness.

Evidence: [Joern acceptance](phase3-joern-evidence/workflow.json),
[isolated engine/cache measurements](phase3-joern-evidence/engine-workflow.json).
Setup and limitations: [current design](phase3-code-context.md).

---

## Historical implementation and earlier acceptance

# Phase 3 code aware FYP 1 acceptance update

6 December 2026. The previous acceptance below covered runtime/catalog matching.
The new source-aware milestone adds the following requirements for the fixed
FUXA petroleum demonstration. Its final native acceptance is recorded separately.

- [x] Establish actual selected FUXA source from the maintained image and retain hashes/license.
- [x] Distinguish the differing local checkout from deployed image source despite equal version strings.
- [x] Parse bounded server JavaScript with Acorn without executing application modules.
- [x] Persist a versioned graph with file/line provenance and static/inferred/unresolved relationships.
- [x] Review an industrial polling read, native control request and HTTP tag read/write paths.
- [x] Correlate selected source files, stored configuration and Phase 2 runtime evidence.
- [x] Detect selected-source, package configuration, settings, project database and discovery changes.
- [x] Preserve catalog review hashes, exclusions, vendor conflicts and unknown actor prerequisites.
- [x] Add individual prerequisite/source-coverage explanations without claiming exploitation.
- [x] Provide sanitized node-ID retrieval and focused native graph inspection.
- [x] Build deterministic objective regions with byte/token accounting and omission reporting.
- [x] Retain Nmap/Zeek examples, applicability explanations and reviewed-source metadata in handoff.
- [x] Recognize passive-Zeek-only link evidence without inventing active reachability.
- [x] Preserve proposal-only planning, scope checks, history and exports.
- [x] Final real-model native workflow and installed verification accepted.

See [design, source identity, scope and demonstration](phase3-code-context.md)
and [native results](phase3-code-evidence/workflow.json). Only a successful, revision-matched run is acceptance. Final executed test counts and prompt measurements must come from
those saved results, not the older catalog checklist below.

# Phase 3 — fixed FYP-1 knowledge acceptance

Completed review update, 5 December 2026. Scope: source-backed security context
for the supported FUXA/Modbus petroleum environment. AI planning is separate.

## Executed code aware acceptance

The installed primary project passed **207 JavaScript checks** (173 backend/scripts,
34 frontend), **12 Python planner checks**, and **seven native end-to-end checks**.
The corrected native pump path uses coils, with the prepared fill/draw bindings
checked independently against the project configuration. Twelve selected source
files match the running application; the graph contains 695 nodes,
845 relationships and four bounded path views.

For control authorization, the runtime-only reduced baseline was
16,545 bytes and the source-enriched context was
18,522 bytes. The provider reported
6,761 prompt tokens and 353
output tokens; inference took 204.4 seconds.
The accepted proposal is unexecuted. Export matched the saved context, and tank
inventory, flows, pump-running states and automatic/trip state remained unchanged.
The audit removed its own temporary deployment and dedicated planner. All seven
retained catalog/workspace native checks also passed; their new evidence is in
`phase3-code-evidence/catalog-compatibility`, without replacing the old records.

This meets the clarified Phase 3 FYP-1 criterion for the supported image/server
paths. It does not establish universal analysis, effective authorization,
full advisory localization, model accuracy across objectives or attack execution.
Source snapshots and existing catalog/earlier phase evidence are preserved.

The historical catalog acceptance below remains useful but is not the sole basis
for this new milestone.

## Implemented and tested

- [x] Official ATT&CK ICS STIX and GitHub vendor advisory snapshots, hashes and provenance.
- [x] Standard npm SemVer evaluation with conservative build-suffix uncertainty.
- [x] Individually resolve all eight originally missing/endpoint package mappings to FUXA.
- [x] Review deployment/access prerequisites for all 29 vendor advisories.
- [x] Bind each review to the exact advisory content hash and source URL.
- [x] Changed sources invalidate their reviewed override; incomplete review marks context outdated.
- [x] Retain vendor version conflicts and proof-of-concept limitations rather than guessing.
- [x] Distinguish reviewed requirements from verified deployment facts.
- [x] Show version-excluded requirements as not evaluated, not satisfied or absent.
- [x] Keep missing settings, accounts, permissions and actor access unknown.
- [x] Preserve Zeek/probe/configuration provenance and immutable Phase 2 inputs.
- [x] Native display/export includes review coverage, prerequisite status and conflict notes.
- [x] All source matching remains context-only: no target probes, exploit execution or AI calls.

## Executed validation

**182 regression checks passed** (151 backend/scripts, 31 frontend).
The advisory matrix includes all 29 affected/ambiguous-version cases, current-release
exclusions, unrelated products, source changes and invalid review data.
**Seven combined native pipeline/workspace checks passed**, including fresh Nmap/Zeek
discovery, context building, unchanged facts, reviewed UI and JSON export.

Current sample: 32 knowledge records, eight resolved package mappings, 29 reviewed
advisories, 28 version exclusions, one uncertain advisory and zero confirmed
vulnerabilities. These exclusions apply to individual reported ranges, not overall safety.

[Review rationale and all prerequisites](phase3-advisory-review.md),
[executed workflow](knowledge-evidence/reviewed-prerequisites/workflow.json),
[exported context](knowledge-evidence/reviewed-prerequisites/context.json).

## Explicit uncertainty and later scope

- GHSA-p69w-mmfv-xrfj has contradictory affected-version metadata/prose. Product
  mapping is resolved; version applicability stays unknown pending publisher clarification.
- Runtime satisfaction of reviewed prerequisites remains unknown unless separately
  supported by evidence. This phase does not test authorization or exploitation.
- Additional products, dependency/SBOM scanning and more relevance rules are future
  scope extensions. They are not claimed by this fixed-environment acceptance.
- AI planning, action selection and attack execution remain separate and unchanged.

Rebuild saved security context after this update; changed review hashes mark older
contexts outdated. This completes the requested Phase 3 source-review work while
preserving uncertainty, not an exhaustive or certified security assessment.


## Existing deployment compatibility and warning repair — 6 December 2026

- [x] Audit the existing `crucible-tank-fuxa:phase1` immutable image without starting an audit application.
- [x] All twelve selected source hashes match the retained profile; the Node interpreter bytes match the previously reviewed image.
- [x] Register only that reviewed immutable image as compatible; unreviewed images and modified source remain limited.
- [x] Refresh the displayed graph after Build security context; reject delayed initial graph reads.
- [x] Show specific freshness remedies for newer discovery, changed analysis, expired evidence and catalog review.
- [x] Repeat discovery and context build on the existing user deployment: 12 matched files, supported analysis, available code context and no stale reasons in three repeated reads.
- [x] Verify both reported warning banners are absent through native Electron IPC and inspect a sanitized code reference.
- [x] Complete JavaScript regressions: 175 backend/scripts plus 37 frontend checks pass (212 total).

Evidence: `phase3-code-evidence/existing-deployment-fix/`. The original deployment
was not replaced or reset. Discovery still becomes historical after five minutes;
that is an intentional freshness policy, not a missing-source defect. The one
conflicting vendor advisory remains insufficient-information by design. The AI
model was not rerun for this compatibility/UI repair; earlier real-model evidence
is retained separately.


## Analysis workspace UX update — 7 December 2026

- [x] Combine discovery and security context into one Analysis workspace/action.
- [x] Show a compact summary first; move provenance and coverage behind Evidence.
- [x] Provide filterable, paginated results with one selected detail panel.
- [x] Provide an on-demand interactive Joern graph and separate network view.
- [x] Retain assets, connection settings, unknown prerequisites, source records and exports.
- [x] Consolidate freshness/verification warnings without suppressing their meaning.
- [x] Prevent delayed initial/graph reads from replacing a newer analysis.
- [x] Verify keyboard navigation, compact viewport and partial-failure behavior.
- [x] Installed regression suite: 178 backend/scripts + 38 frontend checks pass.
- [x] Ten native UX fixture checks and five real FUXA workflow checks pass.

The phases remain distinct saved backend records. The UI sequences the existing
APIs; AI planning and execution are not part of this action. Evidence:
`analysis-ui-evidence/mock-workflow.json` (explicit UI fixtures) and
`analysis-ui-evidence/live/workflow.json` (actual FUXA deployment).
The actual run preserved all eight sandbox container IDs, start times and restart
counts. Earlier phase evidence is retained.


## Recovery-v4 source verification repair (9 December 2026)

- [x] Independently reviewed recovery-v4 immutable FUXA image: all 12 selected server files and Node executable match; refreshed live Analysis reports selected_files_exact_match.
- [x] Full regression suite: 192 backend/script and 46 frontend tests passed.

Evidence: `source-verification-evidence/recovery-v4/`.

- [x] Live native Refresh Analysis and plan generated, validated, saved and exported a real six-target proposal; all eight sandbox services unchanged.
