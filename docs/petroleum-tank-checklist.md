# Recovery revision v4 acceptance 9 December 2026

- [x] Removed remembered HH latch; high interlock clears below 90% and high warning below 80%.
- [x] Verified receipt at 60% after a high trip and receipt after the 29% outlet cutoff.
- [x] Blocked manual requests clear instead of automatically restarting when a limit clears.
- [x] Native Reset tank restores 50%, both requests OFF, manual mode, default setpoints and cleared alarm flags.
- [x] Verified no further browser warning tones are scheduled after reset clears active alarms.
- [x] 14 controller tests, 234 regressions and all 15 native workflow checks passed.
- [x] Six live checks on the saved sandbox passed, including reset from an active low alarm and a held receipt request.

Evidence: [current acceptance](tank-evidence/recovery-v4/acceptance.json),
[native workflow](tank-evidence/recovery-v4/latest.json),
[saved sandbox](tank-evidence/recovery-v4/saved-sandbox-verification.json).
Saved state: 50% inventory, pumps stopped and all current alarm flags clear.
Reload FUXA to see **Reset tank** and its updated instructions.

# Current recovery and reset policy 9 December 2026

This revision supersedes the latched-trip instructions below. HH is now a live
level condition: inlet blocked at >=90%, clears below90%; warning at >=80%,
clears below80%. The low cutoff blocks only transfer at <=30%, never receipt.
Rejected manual pump demands are cleared rather than held for an unexpected restart.
The operator can start the permitted pump after returning to a safe range.

The existing reset button is now labelled **Reset tank**. One click sends the
existing reset coil through FUXA and Modbus to the PLC, which resets the internal
process service to the configured 50% initial inventory, clears both pump requests
and automatic mode, restores 30/70 auto setpoints, and clears current alarm flags.
No separate Stop receipt or manual unlatch sequence is required. This is a full
simulation reset, not a claim that a real petroleum tank can change inventory instantly.
Sound follows current alarm flags and stops when those conditions clear. Historical
native FUXA alarm records may remain visible as history, not active alarm states.

Earlier completion records below apply to their explicitly named revisions.

# Interlock and alarm acceptance 9 December 2026

- [x] Warning at 80%, receipt/inlet trip at 90%, transfer/outlet cutoff at 30%.
- [x] Transfer works with the high trip latched; receipt works after low cutoff and any required high-trip reset.
- [x] Native FUXA pump buttons select manual mode; high/critical/low alarms configured.
- [x] User-enabled repeating sound generated from live FUXA alarm tags.
- [x] Trip reset requires manual mode, receipt OFF and level <=80%.
- [x] 13 controller checks, 190 backend/script and 44 frontend regressions passed.
- [x] All 14 native workflow checks passed, including failures, watchdog and reset.
- [x] Saved sandbox migrated with a project backup; four live checks passed and all eight services healthy.

Evidence: [acceptance](tank-evidence/interlock-v3/acceptance.json),
[native workflow](tank-evidence/interlock-v3/latest.json),
[saved sandbox](tank-evidence/interlock-v3/saved-sandbox-verification.json).
The saved tank was left at 50% with both pumps stopped. Reopen or reload an old FUXA
window and click **Enable alarm sound** once. Sound silence does not reset a trip.

# Current operating policy update 9 December 2026

The current demo uses an 80% high-level warning, a 90% latched receipt/inlet trip,
and a 30% transfer/outlet cutoff. These are operator-selected educational limits,
not API 2350 prescribed percentages or the earlier calculated 92.58/96.29% example.
Published tank capacity and receipt-flow provenance remain unchanged.

At 80%, the high alarm activates; receipt can continue until the 90% trip.
At 90%, only receipt is interlocked. Transfer can drain the tank while the receipt
trip remains latched, until the 30% low limit blocks the outlet. Below that limit,
receipt can refill after any high-level trip has been reset. To reset, select
Manual mode, Stop receipt, drain to <=80%, then Reset trip. Pump start/stop buttons
select manual mode so the automatic cycle does not override the operator.

Open native FUXA and click Enable alarm sound once. Browser audio requires a user
gesture. The annunciator reads live FUXA alarm tags, uses a repeating warning tone,
and suppresses sound on stale/disconnected data. Silence affects sound only;
controller interlocks and native FUXA alarm records stay active. Speaker volume
and browser/system mute still affect audibility. This is an educational software
interlock, not an independently certified petroleum safety system. With accelerated
inventory and sampled control, a small scan/polling overshoot around 90% is possible.

Earlier numerical design and screenshots below are historical where they differ.

# Petroleum tank acceptance — numerical revision v2

Verified in the installed primary project on 5 December 2026.
The prepared record is **FUXA petroleum terminal (study v2)**.

## Completed and verified

- [x] Petroleum case data verified against RIVM Appendix E p.105 and the MIIB receipt timeline.
- [x] Published capacity/receipt, derived alarm limits and lab settings distinguished per parameter.
- [x] 6,000 m³ tank; 550 m³/h receipt; 890 m³/h headroom calculation basis.
- [x] Calculated warning 92.58% and latched HH software trip 96.29%; conservative rounding checked.
- [x] Explicit ×360 inventory clock; communication and watchdog retain real time.
- [x] Modbus map v3 uses m³ and m³/h without overflowing UInt16 capacity registers.
- [x] FUXA, controller and separate process agree on capacity, register version and time scale.
- [x] Real native FUXA receipt/transfer clicks change live level and tank graphics.
- [x] Automatic fill/transfer cycle and guarded trip reset operate correctly.
- [x] Lost Modbus connection is visible; recovery restores advancing data.
- [x] Controller loss de-energizes actuators; process loss is separately detected.
- [x] Eight owned services, exactly one uploaded FUXA and restricted runtime privileges.
- [x] Discovery still matches the scenario oracle and direct FUXA-to-process access is prohibited.
- [x] Reset restores 50% inventory, stopped pumps, clear trip and native FUXA project.
- [x] Versioned images and a distinct demo name preserve older saved deployments.
- [x] Sources, calculations, assumptions, migration and demonstration instructions documented.

## Results

- **136 regression checks passed:** 106 backend/scripts and 30 frontend.
- **11 deterministic model checks passed:** physical unit conversions, inventory balance,
  bounds, headroom, interlocks, explicit time acceleration and Modbus register limits.
- **12 native workflow checks passed:** [executed results](tank-evidence/buncefield-v2/latest.json),
  including the numerical contract, failure recovery, discovery and reset.
- [Source URLs, page locations and downloaded-PDF hashes](tank-evidence/parameter-sources.json).
- [Installed source/test validation record](tank-evidence/buncefield-v2/validation.json).

The December 2 results in `tank-evidence/latest.json` and earlier live-deployment
files remain historical evidence for the old 20,000 L scenario. They are not
evidence for these revised numbers. Use the revision-specific directory above.
The full test removes its temporary deployment; use **Add FUXA demo** to stage
the persistent demo you want to show. Existing records retain their old values.

## What this establishes

Phase 1's fixed software environment still supports deployment, real application-to-controller
communication, software controls, failure visibility, scoped network checks and reset.
This numerical update adds a traceable petroleum case basis without changing phase scope.
It does not validate physical petroleum dynamics, reproduce Buncefield, certify API 2350
compliance or provide an independent safety system. Transfer/initial/reset/automatic
settings remain openly declared lab choices. See [the parameter ledger](petroleum-tank-parameters.md)
and [the demonstration guide](petroleum-tank-demonstration.md).
