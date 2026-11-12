Code-aware extension: the reviewed catalog described here is preserved. Current
source-analysis and handoff scope is documented in `phase3-code-context.md`, with
separate acceptance in `phase3-checklist.md`. Catalog matching by itself does not
complete the newly requested code-aware milestone.

Current review update: all eight package mappings are individually resolved and all 29 advisory prerequisites are reviewed. One vendor version conflict remains explicitly unknown. See [the review rationale](phase3-advisory-review.md) and [current checklist](phase3-checklist.md).

# Phase 3: official-source security knowledge foundation

Phase 3 attaches explainable security context to saved Phase 2 facts. It does not
run exploits, probe targets, generate an AI plan or claim confirmed vulnerabilities.

## Reused components

| Component | Responsibility | What remains CRUCIBLE's integration |
| --- | --- | --- |
| Official MITRE ATT&CK ICS STIX 2.1 collection | Published technique identifiers, versions and provenance | Two reviewed lab relevance rules, not automatic assignment of every technique |
| FUXA vendor repository advisories through GitHub REST | Published advisory IDs, CVEs, package names, affected ranges and update times | Associate supported product aliases with installed Phase 2 application identity |
| npm `semver`, pinned 7.8.6 | Parse and evaluate supported version ranges | Preserve uncertainty around vendor build suffixes and missing product mappings |
| Existing Docker/Nmap/Zeek evidence | Installed identity, protocol observations and configured/observed links | Preserve evidence source and unknown prerequisites |

This uses published frameworks and maintained comparison code. It is not a new
vulnerability scanner or a replacement for a full threat-intelligence platform.
No OpenCTI, search cluster, model service or new continuously running container is added.

## Source refresh and traceability

`npm run knowledge:refresh` downloads fixed official public endpoints. It does
not upload an application, discovery report, credentials or IP addresses. GitHub
pagination is bounded; HTTP errors or an incomplete page sequence abort publishing.
Raw source snapshots are retained in content-addressed generation directories.
A manifest with SHA-256 hashes and UTC import time is published only after the
compiled catalog validates. Runtime context building reads these files offline.
It checks hashes and constrained paths before using them. The raw advisory bodies,
including any examples they contain, are not copied into the context as executable
instructions. Dataset hashes are integrity evidence, not cryptographic publisher signatures.

The initial snapshot, imported 5 December 2026, contains ATT&CK ICS **20.1** and
**29 vendor advisories**. The compiled catalog has **32 records**: 29 advisories,
one reviewed Modbus context and two explicitly selected ICS technique contexts.
Retaining the whole STIX collection does not mean all its techniques have been
mapped or independently reviewed for our lab.

Eight advisory entries originally had missing/unrecognized package names. Their
individual source-bound reviews now resolve product identity. Deployment prerequisites
remain unverified, and a contradictory vendor version claim remains unknown. Unknown/unsupported ranges also remain unknown. Withdrawn vendor
advisories are excluded; revoked/deprecated selected techniques cannot be silently
used. Source import is automated metadata validation, not manual expert review.
The older manual Modbus review date remains part of the overall review-age policy.

## Matching behavior

An installed, attributed application identity is required for a confident product
match. A banner, image name or open port does not establish FUXA identity. An
affected version produces a candidate with deployment/access prerequisites still
unknown, not a confirmed vulnerability. Known unrelated software receives no FUXA
advisory assignment. Missing/conflicting versions or uncertain build suffixes
remain uncertain.

Actual Modbus responses and separately attributed Zeek Modbus observations provide
protocol context. Captured messages do not by themselves establish response success,
supported writes or unauthorized access. Zeek-backed link evidence can support
communication-dependency relevance without implying an attacker can interrupt it.

Official references:

- [MITRE ATT&CK STIX data](https://github.com/mitre-attack/attack-stix-data)
- [GitHub repository advisories API](https://docs.github.com/en/rest/security-advisories/repository-advisories)
- [npm's maintained SemVer library](https://github.com/npm/node-semver)

## Demonstration

1. Open the current petroleum environment and run Phase 2 discovery.
2. Select **Security knowledge → Security knowledge → Build security context**.
3. Inspect candidate, excluded and insufficient-information results separately.
4. Expand source records and prerequisites; inspect the official import date.
5. Export context JSON. It contains discovery run ID, catalog hash, source snapshot
   hashes, upstream identifiers, evidence and explicit no-execution boundaries.

Old contexts become outdated when their catalog hash differs; rebuild them.
The new refresh command is a maintainer action, not an automatic network request
triggered by a user building context. Failed refresh leaves the last catalog usable.

## Remaining scope

This milestone supports the fixed FUXA/Modbus environment. Broader software
onboarding needs reviewed product/namespace mappings and relevant feeds; it is
not solved by matching arbitrary names. Dependency-image vulnerability scanning,
additional protocol knowledge, automated scheduling and additional ATT&CK mappings
are not implemented here. Advisory-specific unknowns need later controlled validation.
AI planning, action selection and attack execution remain later-phase work.
