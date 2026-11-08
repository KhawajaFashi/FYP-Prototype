Historical starter checklist. For the current official-source implementation and remaining reviews, use [Phase 3 checklist](phase3-checklist.md).

# Security knowledge completion checklist

Scope: attach reviewed, explainable security context to Phase 2 assets/topology.
This checklist does not include AI planning or attack execution.

## Implemented and verified by regression tests

- [x] Bundled versioned catalog with primary-source citations, review dates and hash.
- [x] Two vendor FUXA advisories, Modbus context and two MITRE ICS technique contexts.
- [x] Product matching uses software kind and installed-package provenance.
- [x] Affected-version matching handles inclusive/exclusive boundaries and uncertain suffixes.
- [x] Unknown/conflicting identities and versions remain uncertain.
- [x] Port numbers, image tags, HTTP banners and runtime versions do not become FUXA identity.
- [x] Match results distinguish supported conditions, possible relevance, exclusions and insufficient information.
- [x] Access, authorization, write support and script/security prerequisites are not invented.
- [x] Topology evidence remains configured/probed/observed; no transitive attack path is generated.
- [x] Each result retains the discovery reference, source citations and missing conditions.
- [x] Matching is a pure transformation; orchestration never invokes discovery or target commands.
- [x] AI planning, exploitation and attack execution remain absent.
- [x] Immutable knowledge/history storage is separate from original discovery evidence.
- [x] Freshness tracks discovery changes, partial/stale input, catalog changes and overdue source review.
- [x] Backend uses separate model, matching/service and controller/route responsibilities.
- [x] Native Electron build/read/export view with escaped reported text.
- [x] API rejects user-supplied targets, prompts, commands and catalog records.

## Installed workflow verification

- [x] Build context from a fresh discovery of the existing seven-service demo.
- [x] Verify both older FUXA advisories are excluded for installed version 1.3.6-3032.
- [x] Verify protocol/technique context preserves unknown write/access conditions.
- [x] Verify native Electron build, source display and JSON export.
- [x] Verify a fresh evidence-store instance reads saved history.
- [x] Verify original Phase 2 evidence and process values remain unchanged.

Regression result: 107 tests (80 backend/scripts, 27 frontend).
Installed verification on 2026-11-26: all seven `npm run test:knowledge` workflow
checks passed. The installed primary project also passed all 107 regression tests.
The recorded demo produced two protocol-context matches, six potentially relevant
technique/link contexts and two excluded older advisories. No vulnerabilities were
confirmed and no attacks were planned or executed.

Evidence: [workflow results](knowledge-evidence/latest.json),
[desktop view](knowledge-evidence/security-context.png) and
[compact desktop view](knowledge-evidence/security-context-compact.png).

All 25 installed source/documentation files were checked against the staged hashes.
The original application library, seven deployed services, process values and Phase 2
discovery evidence were preserved.

## What remains

- Source coverage is intentionally limited to the five reviewed starter records.
  Add and review more product advisories/protocol records as the supported scope grows.
- Source refresh is manual; automated advisory/STIX ingestion and update scheduling
  remain extensions. The review-age warning is implemented.
- Unknown applicability conditions require later controlled validation. They are not
  failures of knowledge matching and must not be silently assumed true.
- AI planning, action selection, safety validation for execution and attack execution
  are later phases, not unfinished components of this knowledge matcher.

This establishes the knowledge-layer implementation for the fixed FYP-1 lab, not
an exhaustive security assessment. See [implementation and use](security-knowledge.md).

