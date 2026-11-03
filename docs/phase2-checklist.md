## On-demand Zeek update — 5 December 2026

- [x] Normal traffic captured before all active discovery checks.
- [x] Built-in Zeek connection/Modbus analysis replaces the custom socket collector.
- [x] Offline analysis has no network access; capture privileges are confined to a bounded helper.
- [x] Owned-address filtering, incomplete evidence and rejected connections tested.
- [x] 142 regression checks and six native checks passed on the updated implementation.
- [x] CPU/memory measured; [results](phase2-evidence/zeek/resources.json).
- [x] Raw validation PCAPs, snapshot and timestamps retained in `phase2-evidence/zeek`.

See [capture design and limits](phase2-passive-capture.md). Prior Nmap-only validation below is historical.

# Phase 2 — current Nmap-backed discovery acceptance

Verified 5 December 2026 against the current eight-service petroleum environment.
Phase 2 provides **asset, software/version and topology facts** for the next phase.
Security knowledge and AI planning remain separate.

- [x] Replace custom TCP reachability checks with pinned Nmap 7.99 TCP connect discovery.
- [x] Keep host/IP/port scope restricted to the selected owned deployment.
- [x] Run probes without root, capabilities, host mounts or Docker socket access.
- [x] Bound Nmap rate, retries, concurrency, time and output; retain incomplete/unknown results.
- [x] Record Nmap version and scan method in saved JSON and show its provenance in the UI.
- [x] Confirm HTTP/Modbus separately; avoid claiming protocol identity from a port number.
- [x] Retain installed package/interpreter and reported HTTP version evidence.
- [x] Preserve unknown versions, configured zones and point-in-time socket provenance.
- [x] Match eight assets, nine zone memberships, seven unique endpoints, five links and three package identities against the authored petroleum oracle.
- [x] Test hidden versions, deceptive titles, opaque TCP and stopped services using independent fixtures.
- [x] Verify discovery leaves tank level and pump requests unchanged.
- [x] Preserve saved results, stale-state handling and native JSON export.
- [x] Replace the long details card with separate Overview, Services, Discovery, Security knowledge, AI planning and Maintenance panels.
- [x] Verify keyboard navigation, selected-panel persistence, compact layout and hidden destructive controls.
- [x] Keep old evidence readable; report missing tool setup instead of silently using the old scanner.
- [x] Document licensing, sources, setup and limits.

## Executed checks

- **140 regression checks:** 110 backend/scripts and 30 frontend.
- **Four independent fixture checks:** [results](phase2-evidence/nmap/accuracy-fixtures.json).
- **Six native current-scenario/workspace checks:** [results](phase2-evidence/nmap/workflow.json).
- [Saved Nmap-backed snapshot](phase2-evidence/nmap/snapshot.json).
- [Tool selection, architecture, licensing and limitations](phase2-discovery-tools.md).

The fixed FYP-1 Phase 2 scope is implemented and validated on the authored cases.
This is not a universal discovery guarantee or a Dragos-equivalent OT monitoring
platform. Nmap supplies TCP reachability; CRUCIBLE supplies owned inventory,
configured zones, selected read-only protocol checks and package metadata.
No broad subnet discovery, UDP/IPv6 scan, passive industrial packet analysis,
physical device/firmware identification or unrestricted version probing is claimed.

Start the environment and use **Discovery → Discover assets** to obtain fresh
context. Old snapshots retain their old engine provenance. Run
`npm run discovery:build` if the tool image is absent; `npm run tank:build`
now also prepares it. Reproduce with `npm test`, `npm run test:phase2:accuracy`
and `npm run test:phase2`. Prior pipeline evidence remains under
`docs/phase2-evidence`; it does not replace this revision's results.
