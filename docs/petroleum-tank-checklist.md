# Current FYP-1 petroleum tank acceptance

The current prepared demonstration is **FUXA petroleum terminal**. The old
seven-service pressure/pipeline example remains a separate historical scenario.

## Implemented and verified

- [x] Oil-and-gas-relevant atmospheric product receipt/transfer case documented.
- [x] Industry/research sources distinguished from chosen numerical assumptions.
- [x] Separate inventory process, virtual PLC, controlled Modbus path and uploaded FUXA.
- [x] Eight owned services with exactly one FUXA; no reference SCADA instance.
- [x] Native FUXA tank graphic, live level/flow/inventory and actual pump/valve states.
- [x] Receipt/transfer controls originate from real native FUXA click events.
- [x] Automatic inventory cycle and latched high-high interlock.
- [x] Guarded trip reset and low-level transfer protection.
- [x] Loss of Modbus shown in FUXA; recovery re-establishes advancing readings.
- [x] Controller loss triggers the model actuator watchdog; restarting does not resume held commands.
- [x] Process-link failure has a separate FUXA indicator and clears held pump requests.
- [x] Petroleum discovery matches the independently authored scenario oracle.
- [x] Reset restores 50% inventory, stopped pumps, clear trip and native project.
- [x] Discovery includes the process service and checks prohibited direct FUXA access.
- [x] Source/configuration/project definitions and demonstration instructions saved.

## Final validation record

Regression suite: 136 checks passed (106 backend/scripts and 30 frontend).
Deterministic model suite: seven checks passed.
All 11 full native workflow checks passed in the installed primary project.
Full native workflow evidence is written by `npm run test:tank` to
[`tank-evidence/latest.json`](tank-evidence/latest.json), with screenshots.
The final run also verified controller-watchdog behavior, process-link
failure/recovery and accuracy against `scripts/fixtures/petroleum-tank-truth.json`.
Inspect its individual results and cleanup/error fields, not just this checklist.
[Installed demonstration evidence](tank-evidence/live-deployment.json) additionally
compares native FUXA commands with independently read process inventory.

The historical Phase 1/Phase 2 evidence is retained. The tank oracle scores eight
assets, nine industrial network memberships, seven unique service/protocol
endpoints, five scenario communication links and three installed package identities.
The process image includes Pymodbus, but package presence is not proof of its use.

## Boundaries

No physical hydrocarbon equipment, independent safety hardware, certified SIL,
plant calibration or standards-compliance assessment is claimed. The shared
software interlock is not the independent overfill protection recommended for
real petroleum facilities. The model omits petroleum-specific hydraulics and
thermodynamics. Read [design and source limits](petroleum-tank-scenario.md).

No new AI/security-knowledge functionality is part of this update.
