# Planner-relevant depth review — 11 December 2026

The current priority is evidence that changes a test procedure or its interpretation.
Completing the four-phase pipeline does not establish completeness within each phase.
These changes support the maintained FUXA petroleum-terminal profile; they are not
an application-independent industrial assessment engine.

## Implemented and observed

| Phase | Change | Evidence and practical limit |
|---|---|---|
| 1: deployment and integration | Read command coils independently before and after fresh FUXA tag reads; retain typed commands, agreement, sample window and process observations. | Live verification found stable manual commands and agreement between FUXA and PLC. It issued no writes. Command stability is not stable-process proof, a safe fixture or approval to execute. |
| 2: discovery | Retain expected/reported candidate paths by origin, missing origins, passive-window ordering and endpoint confirmation type. | Fresh collection covered the authored candidate matrix and completed passive capture before active probing. This is bounded coverage, not exhaustive discovery; packet silence never proves isolation. |
| 3: application evidence | Parse selected hash-verified FUXA source with Acorn to confirm the concrete GET/POST routes, request shapes and guard references. Preserve Bool/UInt16 types and divisors in stored tag mappings. | Actual source supports `/api/getTagValue` and `/api/setTagValue`. Guard names do not prove effective enforcement or valid accounts. Source hashes bind the review to selected files, not every dependency or runtime path. |
| 3 → 4 | Carry operation contracts, unknown identities, historical command observations, bounded discovery coverage, advisory conflicts and source locations into focused planning. Reject unsupported paths, missing typed mappings and incomplete affected scope before inference. | Prevents generating a write test from a read-only observation or inventing a command mapping. Communication objectives receive freshness/recovery decision rules. |

Independent verification is a privileged CRUCIBLE observation. It does not imply
that an attacker at the selected starting asset has equivalent access. Historical
baseline observations retain their timestamps and require re-observation before
any future state change.

At startup, Docker was unavailable and the maintained sandbox's two ingress
gateways remained exited after Docker returned. The existing Start workflow
restored them before the evaluation lifecycle baseline was captured. Restart
reliability and recovery acceptance across the complete service set remain
Phase 1 depth work; the evaluation's unchanged-container check starts after that
repair and does not imply that startup was flawless.

Live artifacts are retained under `output/phase-depth-2026-12-11/`:
`command-baseline.json`, `knowledge.json`, `preflights/` and `regressions.log`.
The preflight replay exposed a context-budget regression for the richer F03
fixture. Its failure must be preserved alongside the repaired replay.
The final replay at `preflights-repaired-coverage/` prepares all ten inference
contexts within the unchanged budget and verifies all five expected gates.

## Next depth work, in priority order

1. **Verified policy and identity evidence.** Define an owner-reviewed policy for
   the maintained fixture and record effective auth settings, test-account roles,
   session method and operation permissions. Revalidate against the running app;
   never derive accounts from middleware names. Unknown policy remains a blocker
   to an authorization verdict.
2. **Executable operation contracts.** Confirm request/session construction,
   command-to-coil address convention, controller interpretation and per-request
   readback. A source route and stored tag declaration remain weaker than a
   verified end-to-end operation. Keep identical payloads across identity
   comparisons and restore immediately on a prohibited effect.
3. **Safe fixture and recovery.** Establish process bounds, interlocks, competing
   actors and verified restoration of both command state and inventory. Restoring
   `fillDemand` alone cannot undo inventory movement. No reset endpoint or
   scheduler state is assumed.
4. **Discovery visibility and causality.** Add scenario-specific negative paths,
   capture visibility checks and origin-qualified evidence. Separate spontaneous
   communication from traffic caused by probes. Expand ports/protocols only with
   an explicit coverage claim and observable acceptance criteria.
5. **Deeper source and advisory applicability.** Expand beyond the selected files,
   resolve dynamic dispatch where possible and map advisories to effective
   configurations and reachable operations. Contradictory vendor version claims
   remain insufficient information until reviewed.
6. **Evidence budgeting.** Keep required uncertainty and operation semantics while
   reducing duplicated source/configuration facts. Verify richer evidence on the
   existing model window before increasing it or changing models.

The evaluation pack is an inspection tool, not training data to reuse as an
unseen benchmark. Dataset development and fine-tuning follow a trustworthy
baseline, independent review and a separate held-out set.

## Subsequent policy/contract work

The [verified fixture revision](fuxa-policy-contracts.md) now exercises real FUXA
sign-in, JWT middleware, the original permission closure and command routes with
controlled in-memory users/devices. It verifies both allow/deny behavior and
immediate independent fixture-state readback, with source/image/probe hashes.
Those identities remain explicitly scoped to that disposable route fixture;
deployment users, real storage/session behavior and real-PLC effects are not
silently promoted to verified evidence.

Typed request, per-step observation, recovery and outcome contracts now preserve
the exact supported operation and unresolved prerequisites. This completes the
fixture layer of priorities 1–2 above. The full live policy/identity and safe
process/recovery integration remain separate depth work before execution.
