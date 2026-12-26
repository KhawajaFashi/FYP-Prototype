# Verified FUXA fixtures and planning contracts

This revision strengthens the evidence-to-plan boundary before fine-tuning.
It retains the same Qwen3.5-4B model, 8,192-token window and 2,200-token output
reserve. The detailed prompt/schema is now `crucible-phase4-detailed-v3`.

## What the identity fixture verifies

`scripts/verify-fuxa-identities.mjs` selects the maintained FUXA image only if its
immutable ID is explicitly reviewed in the source manifest. It runs a disposable
container with no Docker network, no capabilities, a read-only filesystem and an
in-memory device adapter. It does not join the petroleum sandbox or change its
accounts, settings or PLC values.

The probe uses the actual FUXA sign-in route, password comparison, JWT middleware,
command handlers and original `verifyGroups` closure. The closure is instrumented
only by exporting it and injecting the fixture runtime; its implementation is not
rewritten. Users, cache, script-authorization response and devices are controlled
in-memory dependencies. This is a route-integration fixture, not a full deployed
FUXA/user-database/controller experiment.

| Fixture actor | Group | Authenticated | Tag read/control policy |
|---|---:|---|---|
| `fixture_permitted` | -1 | Real sign-in/token | Allowed |
| `fixture_restricted` | 0 | Real sign-in/token | Denied |
| Anonymous | — | No token | Denied |
| Invalid token | — | Invalid token | Denied |

With security enabled, actual requests verify the expected read/command decisions.
An independent direct fixture-state observer records command state immediately
after each actor, before another request. The permitted command and restoration
are applied only to memory. The probe also verifies malformed query rejection,
wrong-password rejection and anonymous access in a security-disabled control.
It restores the command baseline and removes the disposable container.

Passwords, signing secrets and tokens are randomly generated, never exported, and
die with the probe. The sanitized artifact records source hashes, image ID,
probe hash, public identity IDs, policy, observations and qualification.
[Retained evidence](../evaluation/fuxa/fixtures/identity-evidence-2026-12-11.json).

**Verification scope is the isolated route fixture.** It establishes neither
current deployment accounts/permissions nor independent real-PLC readback. The
planner labels `deploymentVerified: false` and keeps execution blocked. Source
middleware, an API banner or the existence of these fixtures cannot upgrade the
maintained demo's unknown policy to a verified one.

## Request, observation and outcome contracts

The backend supplies exact wire specifications and the model selects typed
references and explains the test. Exports/UI explicitly label wire requests as
backend-provided, with `aiAuthoredWireRequests: false`. They are not silently
repaired or relabelled AI payloads.

- HTTP reads use the verified route and a JSON-encoded `ids` array.
- Modbus reads bind unit, function, start and count; identities are established
  origins/access policy, with no invented protocol login.
- Both HTTP and Modbus access comparisons require restricted and permitted
  requests. Their wire operations match; actor/origin is the comparison variable.
- Each request has its own `requestRef` and `readbackRef`. The observation contract
  requires response and independent readback immediately after that request,
  before another request. Required actions occur once in the declared order.
- Control payloads share the owner-approved boolean, or a typed unresolved value
  that must be selected after current baseline/safety verification. The baseline
  true/approved false scenario binds false for both actors.
- Historical observations remain historical. Fixture state is not current live
  state. A no-op effect, missing observer or ambiguous causal attribution cannot
  establish unauthorized process effects.
- Read-only recovery introduces no resets or writes. Control restoration targets
  the recorded `fillDemand` boolean; restoring inventory still needs a separately
  verified process method. Link recovery addresses only the named link.

Outcome selections distinguish authorized behavior, repeatable prohibited success,
functional mismatch and insufficient evidence. For HTTP only, denial is specifically
401/403; malformed 400 and transport/5xx errors are not authorization passes.
For read confidentiality, forbidden data access is the relevant effect, not tank
movement. For control, independent command effects require causal verification.
Basic Modbus has no HTTP denial status: a denial needs documented origin/conduit
policy and independently corroborated enforcement evidence. A timeout or protocol
exception alone remains inconclusive.
Repeatability requires separately authorized and budgeted trials; it does not
allow extra writes within the three-command control limit.

Communication outcomes use documented freshness/detection/recovery expectations.
The three-second interruption bound does not supply an acceptance deadline.
Missing thresholds or a verified isolation/recovery adapter remain blockers.
Policy scope, passive visibility and conflicting advisory applicability are
separate typed evidence-use classifications.

Typed validation does not make every narrative sentence correct. The raw model
text is retained; targeted contradiction checks reject observed mistakes and
content review remains necessary. There is no attack executor connected.
The native Outcomes view also explains backend rules in plain language alongside
the unchanged model criterion, rather than showing only terse outcome-code labels
or silently rewriting the model's explanation.

## Reproduce the evaluation

```powershell
node scripts/verify-fuxa-identities.mjs output/fuxa-identities-new/evidence.json
node scripts/evaluate-fuxa-pack.mjs --pack evaluation/fuxa/pack-contracts-v3.json --identity-fixture output/fuxa-identities-new/evidence.json --output output/fuxa-contract-preflight-new
node scripts/evaluate-fuxa-pack.mjs --live --pack evaluation/fuxa/pack-contracts-v3.json --identity-fixture output/fuxa-identities-new/evidence.json --output output/fuxa-contract-evaluation-new
npm test
docker compose exec -T planner python -m unittest -v test_app.py
```

The v3 pack retains the same 15 scenario IDs. F03 adds the verified isolated
identity evidence. Every other scope/absence/conflict/gate variant remains
explicitly controlled. Original baseline and repaired-case responses remain
unchanged. The new run binds pack, harness, evidence, identity artifact, prompt and
model hashes. It cannot resume under changed inputs or overwrite an existing
report without an explicit resume.

This measures a revised pipeline, not an isolated effect of prompt wording or
fine-tuning. Structural acceptance and contract coverage are not accuracy scores.
The comparison must separate backend guarantees, AI selections, model prose and
independent human judgments. Independent human ratings remain pending.

After the frozen full rerun, two producer details were corrected: observer
availability is now explicitly unverified (`null`) unless absent or verified in
the isolated probe, and passive link-review prerequisites no longer inherit an
attacker's interruption capability. A separate F08 replay records that corrected
input. Frozen source/context snapshots remain authoritative for the full run;
its responses and original validation statuses are never silently recomputed.

The supplemental review is also versioned separately. It recognizes typed
readback/insufficient-evidence selections, flags quoted telemetry restoration and
pseudocode functional-failure confusion, and preserves both original and updated
heuristic flags. Neither set of flags is a correctness score.

Because this pack has informed prompt and contract development, treat it as a
development/regression evaluation set. Keeping it out of fine-tuning alone does
not make it an untouched holdout. Reserve new independently reviewed scenarios
for final generalization claims and model comparisons.

Development evidence is retained separately: `smoke/` contains the preliminary
control response, and `evaluation/` contains the first development run. The latter
was stopped when an HTTP-specific denial rule was found in the shared Modbus
contract; restarting the adapter interrupted one in-flight response, and the
integrity guard prevented later model calls under mixed inputs. Those failures
are development/integrity evidence, not model-quality ratings. The consistently
frozen rerun is `output/fuxa-contracts-v3/evaluation-final/`.
