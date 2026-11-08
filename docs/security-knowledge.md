Current Phase 3 update: official MITRE/GitHub snapshots and npm SemVer now expand the starter catalog to 32 records. See [the current design](phase3-official-knowledge.md) and [Phase 3 checklist](phase3-checklist.md). The five-record and seven-service descriptions below are historical.

# Security knowledge: factual context, not an attack planner

Phase 2 remains the source of asset and topology facts. This phase attaches a
reviewed set of security records to a saved Phase 2 snapshot. It performs no target
probes, parameter writes, exploit requests, AI calls or attack execution.

## Use in the desktop app

1. Start the uploaded FUXA environment and run **Discover assets** in sandbox details.
2. Open **Security knowledge** and choose **Build security context**.
3. Review matched records, their reasons and **Evidence and prerequisites**.
4. Expand **Reviewed sources** to inspect source titles, URLs and review dates.
5. Choose **Export context JSON** to save the combined context for later phases.

Building context does not automatically rediscover the environment. Missing
Phase 2 evidence produces an actionable error. Historical/partial discovery can
be used for historical review, but is labelled and cannot receive a fully verified
protocol-context status. Rediscover and rebuild before using it for current decisions.

## What is matched

The first catalog contains five reviewed records:

| Record | Match basis | What is deliberately not inferred |
| --- | --- | --- |
| FUXA scheduler advisory, CVE-2026-25939 | Installed FUXA identity; version >=1.2.8 and <1.2.11 | Exploitability from a particular actor position |
| FUXA script test-mode advisory, GHSA-rg3m-cfq7-g6h6 | Installed FUXA identity; version 1.3.0 | Security settings, accessible scripts or command execution |
| Modbus protocol context | Actual protocol response, not port number alone | All function codes, write permission or overall protection |
| MITRE T0836 parameter modification context | Identified Modbus endpoint | Unauthorized writes, controller takeover or real physical effects |
| MITRE T1695 communication dependency context | A recorded industrial topology link and its evidence | Ability to interrupt it or the exact failure consequence |

The prepared FUXA package is version 1.3.6-3032. Both bundled older advisories
are outside their affected ranges. This does not mean FUXA has no other issues.
The catalog is an explicitly limited starting set, not a complete vulnerability feed.

Source summaries were checked on 2026-11-26 against:

- [FUXA scheduler advisory](https://github.com/frangoteam/FUXA/security/advisories/GHSA-c869-jx4c-q5fc)
- [FUXA script test-mode advisory](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rg3m-cfq7-g6h6)
- [Modbus Organization specifications](https://www.modbus.org/modbus-specifications)
- [MITRE T0836](https://attack.mitre.org/techniques/T0836/)
- [MITRE T1695](https://attack.mitre.org/techniques/T1695/)

The reviewed catalog is bundled locally. It is not downloaded when the user builds
context, and the application package is never sent to external knowledge services.
Updates require editing/reviewing the catalog and rerunning its tests. The current
90-day review interval is a project policy, not a freshness guarantee from a publisher.

## Reading the results

- **Match conditions met:** the record's applicability conditions are supported.
  For example, a Modbus response supports the Modbus protocol-context record.
  It never means a vulnerability has been confirmed.
- **Potentially relevant:** enough evidence exists to make a record relevant, but
  important prerequisites remain unknown.
- **Not applicable:** a known condition rules out this particular record, such as
  an installed version outside the source's affected range.
- **More information needed:** identity/version/protocol/link evidence is insufficient
  or contradictory. Unknown is not treated as false or safe.

HTTP banners, image tags, configured service roles and Node/Python runtime versions
cannot stand in for an installed FUXA application version. Matching uses explicit
software kind and installed-package provenance. Version suffixes at a comparison
boundary remain uncertain; versions are not blindly truncated to make them match.
Configured links retain configuration evidence. Read-only probes establish only
reachability at capture time. No transitive attacker path or starting position is inferred.

## Code organization

- `backend/knowledge/catalog.json`: versioned, sourced, reviewed records.
- `knowledge-catalog.mjs`: validates the fixed catalog and computes its content hash.
- `knowledge-matcher.mjs`: pure matching logic; it never starts processes or requests.
- `knowledge.service.mjs`: obtains saved discovery, serializes lifecycle operations,
  matches records, persists results and qualifies freshness.
- `KnowledgeModel`: uses the existing bounded immutable evidence store in a separate
  `knowledge` collection, avoiding duplicate storage logic.
- Knowledge controller/routes: reject custom targets, records, commands and prompts.
- Electron main/preload: exposes only build, read and native JSON export operations.
- `frontend/src/knowledge.js`: renders matched context and unknown prerequisites.

Storage is `<sandboxRoot>-runtime/<sandboxId>/knowledge`. Original discovery files
are untouched. Each context stores its discovery run ID/time/fingerprint and catalog
revision/hash. A new discovery, runtime staleness, partial input, changed catalog or
overdue source review marks saved context outdated. History survives a new backend
store instance and is retained outside disposable container filesystems.

The catalog accepts only maintained selector types and primary-source URL patterns.
It contains descriptions and predicates, not runnable commands or exploit payloads.
The matcher produces independent contextual records, not a ranked attack sequence.

## API and handoff

- `POST /api/sandboxes/:id/knowledge` (empty body): build from saved discovery.
- `GET /api/sandboxes/:id/knowledge/latest`: read context and freshness flags.
- `GET /api/sandboxes/:id/knowledge/history`: saved run summaries.

The JSON includes original assets/networks/links, matched records, applicability
predicates, source references, supporting evidence, missing conditions, limitations
and explicit phase boundaries. Every record has `assessment: context_only` and
`vulnerabilityConfirmed: false`. Boundaries specify no AI planning, attack execution
or network probing. Future consumers must preserve unknowns, evidence provenance
and stale/partial state instead of presenting a match as a confirmed finding.

## Verification and limits

`npm test` verifies catalog validation, affected-version boundaries, misleading
identities, unknown/conflicting versions, protocol versus port evidence, configured
links, stale/partial input, immutable storage, lifecycle ordering, API constraints,
phase separation and safe rendering. `npm run test:knowledge` uses the running
prepared FUXA demo. It explicitly refreshes Phase 2 as setup, then checks the build,
native UI/export, disk persistence, unchanged discovery evidence and process values.
Set `CRUCIBLE_AUDIT_SANDBOX_ID` if more than one prepared FUXA environment is running.

The remaining work is broader source coverage and later validation of candidate
conditions. Automated feed ingestion, more products/protocols and large-scale
knowledge coverage are not implemented. AI planning and attack execution belong
to separate later phases. See [the checklist](security-knowledge-checklist.md).

