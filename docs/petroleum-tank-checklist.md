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
