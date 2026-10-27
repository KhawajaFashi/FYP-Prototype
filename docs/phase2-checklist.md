# Phase 2: asset discovery and topology context

> December 2026 scenario update: the new default prepared demo is the petroleum terminal tank, with native FUXA controls and a separate process service (eight services). See [current tank design](petroleum-tank-scenario.md), [demonstration](petroleum-tank-demonstration.md) and [tank acceptance checklist](petroleum-tank-checklist.md). The pipeline-specific counts and readings below describe the retained historical demo; they do not describe the new tank.

Scope: describe what exists and how it connects, as factual input for the next
phase. Security knowledge, MITRE ATT&CK mapping, vulnerabilities and AI reasoning
belong to the next phase, not this checklist.

## Required for the fixed FYP-1 environment

- [x] Inventory owned containers, runtime state, images, actual addresses and networks.
- [x] Distinguish industrial assets from management ingress gateways.
- [x] Preserve configured Purdue zones and actual network memberships separately.
- [x] Confirm bounded TCP, HTTP and read-only Modbus endpoints.
- [x] Record configured paths, probe-confirmed paths and existing sockets separately.
- [x] Extract selected application device settings without credentials.
- [x] Identify installed FUXA package version, Python/Node.js runtime versions and Pymodbus library version.
- [x] Identify explicit HTTP software/version banners with reported provenance.
- [x] Keep application, runtime, library, image and project versions distinct.
- [x] Preserve unknown identities/versions instead of guessing from ports, names or image tags.
- [x] Keep identification read-only and restricted to owned containers and fixed metadata paths.
- [x] Provide native Electron topology, software/version table and JSON export.
- [x] Persist timestamped evidence and history, flag stale snapshots after changes/reset.
- [x] Compare asset, zone, endpoint, industrial-link and package-version results against an independently authored lab oracle.
- [x] Compare reported runtime addresses with direct Docker inspection.
- [x] Report precision/recall, missed items and incorrect extra items for scored categories.
- [x] Test independent versioned HTTP, hidden-version HTTP and opaque TCP fixtures.
- [x] Reject misleading FUXA page titles and project configuration versions as software identities.
- [x] Verify stopped services have no false live endpoints; verify recovery/reset and preserved history.
- [x] Verify discovery does not change process inputs/outputs or deployed service count.

## Recorded validation

- `npm test`: 81 regression tests (58 backend/scripts, 23 frontend).
- `npm run test:phase2`: ten complete native upload/deployment/discovery/export/failure/reset checks, including accuracy against the fixed FUXA oracle.
- `npm run test:phase2:accuracy`: four checks using three separately authored, isolated HTTP/TCP services, including shutdown.
- Evidence: [full workflow](phase2-evidence/latest.json), [independent fixtures](phase2-evidence/accuracy-fixtures.json), [installed demonstration](phase2-evidence/software-live.json).
- Six unique industrial service/port/protocol endpoints are scored independently of interface aliases. The current lab exposes nine confirmed address/port endpoints; those counts describe different things.
- Precision and recall results apply to the authored test cases and bounded candidate-port scope. They are not proof of universal network discovery accuracy.

## What is left in this scope?

The fixed FYP-1 asset/topology context milestone is implemented and tested.
Before supplying context to the next phase, run discovery again on the environment
you will use and export the fresh JSON snapshot. No security enrichment is needed
to close this Phase 2 scope.

Optional expansion, only if the agreed application/scenario scope changes:

- [ ] Add product-specific collectors for other software or protocols.
- [ ] Evaluate additional industrial applications and larger/more complex networks.
- [ ] Add snapshot-to-snapshot topology change comparison in the UI.

Missing evidence remains explicitly unknown. The current collector supports
installed Node.js packages at fixed paths, Python/Pymodbus metadata and HTTP
banners; it is not a universal software scanner. See the [implementation guide](phase2-implementation.md)
and [accuracy evaluation](phase2-accuracy.md) for limits and reproduction steps.
