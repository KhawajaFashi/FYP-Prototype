# CRUCIBLE: research-backed FYP-1 scenario recommendation

> Superseded for the new prepared demonstration on 2 December 2026: use the [petroleum terminal scenario](petroleum-tank-scenario.md) and [current demonstration guide](petroleum-tank-demonstration.md). The text below is preserved as historical proposal/demo context.

Date: 1 December 2026. Status: researched proposal, not an implemented replacement.

## Recommendation

Keep the uploaded FUXA for FYP-1. Replace the current constant pressure/flow
demonstration with a small, dynamic water-storage-tank process, inspired by
published tank-control testbeds. Keep one controller, Modbus/TCP and the existing
segmented deployment. No OpenPLC replacement, additional protocol, real hardware,
company-template selector or AI/security-knowledge feature is necessary.

Important scope condition: this is a water-process scenario, not a gas pipeline.
If the proposal requires an oil-and-gas-specific process, do not relabel a water
model as a validated petroleum process. Agree the narrower generic-industrial
demonstration with the supervisor before implementation. A published UAH lab also
offers a one-station gas-pipeline example [S5], but its process model would need a
separate examination before adopting its equations or parameters. It is an
alternative to evaluate, not a second scenario to build for FYP-1.

## Why this scenario has a defensible basis

Teixeira et al. (2018), Section 3 and Table 2, describe a water-storage-tank
cybersecurity testbed. Upper/lower level sensors govern filling and draining
through pumps and a valve; supervision uses Modbus [S1]. We propose adapting that
small control pattern, rather than reproducing the paper's hardware or experiments.

The academic basis is the process structure and control sequence. Our simulator,
dimensions, rates, thresholds, virtual controller and FUXA integration remain
CRUCIBLE engineering choices. Do not describe our results as a replication of S1.

## Simple operation

One tank has a measured level, a filling pump, a draining pump and a drain valve.
The pumps are simulated outputs in the existing controller, not new containers.

1. Start the automatic cycle: fill the tank and show its level increasing.
2. At the upper setpoint, stop filling and start draining through the open valve.
3. At the lower setpoint, stop draining, close the valve and resume filling.
4. Stop the cycle: both pumps stop and the drain valve closes.
5. FUXA polls the controller and displays level, flows and actuator states.

The operator changes setpoints or enables/stops the cycle. Sensor readings should
change because of the process, rather than an operator directly overwriting a
pressure register. A sensor override, if retained for testing, must be labelled
as test injection and kept separate from normal controls.

### Proposed dynamics and parameter provenance

Use a basic constant-density volume balance, an engineering simplification:

`next_volume_l = volume_l + (inflow_l_per_s - outflow_l_per_s) * elapsed_seconds`

`level_percent = 100 * volume_l / capacity_l`

Flows depend on the pump/valve states. Account explicitly for reaching empty/full
limits; log any attempted excess rather than silently treating it as valid flow.
Use elapsed simulation time and a deterministic initial state for repeatable tests.

| Proposed value | Value | Origin |
| --- | --- | --- |
| Capacity | 1,000 L | Chosen lab parameter, not extracted from S1 |
| Initial volume | 500 L / 50% | Chosen reset state |
| Lower/upper cycle setpoints | 30% / 70% | Chosen demonstration settings |
| Filling flow when enabled | 15 L/s | Chosen constant-rate approximation |
| Draining flow when enabled | 12 L/s | Chosen constant-rate approximation |
| Nominal update interval | 1 s | Chosen software simulation interval |

For example, a one-second filling step adds 15 L, or 1.5 percentage points in this
example. These are transparent simulation assumptions, not plant operating limits.
This model omits pump curves, pressure-dependent flow, pipe friction, sensor noise,
transport delays, compressibility and fluid chemistry. It is more meaningful than
fixed readings, but it is not a calibrated physical digital twin.

## What changes in the current infrastructure

| Area | Current state | Proposed work |
| --- | --- | --- |
| Controller | `process.py` sets flow to 600 or zero from a pressure threshold | Replace only the process loop with tank volume and fill/drain states; keep the SCASS/Pymodbus endpoint |
| Configuration | Pressure 5000, flow 600, trip 8000 are embedded in code | Put the new parameters, initial state and provenance in a versioned scenario configuration |
| Modbus tags | Pressure, flow, trip, scan and pump/valve/alarm bits | Define level, inlet/outlet flow, low/high setpoints, scan, cycle enable and actuator states; document addresses, scaling, units and intended access |
| Uploaded FUXA project | Pipeline device tags | Configure the new tags against the same controlled Modbus endpoint; keep the existing FUXA package/runtime |
| Operations dashboard | Pressure slider and pump switch | Show one tank, rising/falling level, pump/valve states and cycle controls; read/write through uploaded FUXA |
| Naming and deployment | Hardcoded `oil-gas-pipeline` identifier | Adopt an honest tank-scenario identifier, update assembler paths/settings and create new experiment records rather than mutating old saved evidence |
| Networks and lifecycle | Segmented, owned seven-service FUXA environment | Reuse networks, conduits, ingress, upload, logs and reset; no new infrastructure services required for the retained-FUXA option |
| Phase 2 context | Known services, topology, identities and pipeline device settings | Retain discovery; update tag descriptions and independently maintained expected scenario data, then rerun accuracy checks |

Relevant inspected files include:

- `sandbox/scenarios/oil-gas-pipeline/components/plc/process.py`
- `sandbox/scenarios/oil-gas-pipeline/components/operations/process.service.mjs`
- `backend/services/fixed-environment.service.mjs`
- `scripts/fixtures/phase2-fuxa-truth.json`
- The maintained FUXA project, scenario/topology files, process UI and verification scripts.

The new scenario invalidates old process-specific expected readings. Preserve old
reports as historical evidence; do not mark the proposed tank implementation as
tested merely because the previous threshold demonstration passed.

## FUXA versus SCADA BR

### Evidence that supports keeping FUXA

Fraunhofer AISEC publishes an OT security testbed using Docker, FUXA, a PLC and
a simulated process [S3]. This is primary institutional implementation evidence,
not a peer-reviewed paper; its README says citation is pending and the project
is not actively maintained. Use it to justify component selection, not plant
fidelity or our exact pinned FUXA version.

Guillen-Mass and Magan-Carrion (2026) discuss FUXA and ScadaBR in a peer-reviewed
comparative testbed study; Section 4.5 includes FUXA as a possible HMI in a proposed
blueprint [S2]. This supports its relevance. It does not experimentally validate
our application, process model or integration.

### Evidence for SCADA BR, and migration cost

De Brito and de Sousa (2022) use ScadaBR in an open-source Modbus nuclear-process
testbed [S4]. UAH also documents it in a tank-control teaching lab [S5]. These
support research use of the application, not adopting nuclear simulation for us.

The official ScadaBR README documents Java 8/Tomcat 9 installation and distinguishes
ScadaBR from Scada-LTS. Its version comparison lists no REST API for ScadaBR
1.0-1.2, unlike Scada-LTS [S6]. Do not assume their APIs, versions or identities are
interchangeable. A chosen release still needs its own deployment trial.

Our backend explicitly accepts `fuxa` or `contract` verification adapters; the
operations service uses FUXA-specific tag APIs. Swapping the image alone will not
preserve the current end-to-end demonstration. Migrating to ScadaBR requires:

1. Pin and package the actual ScadaBR release, Java/Tomcat and persistent data;
   establish non-root startup, health checking, reset and clean shutdown.
2. Recreate Modbus data sources, tags, graphical view and controls.
3. Implement and test a supported ScadaBR verification/control adapter, or use its
   native HMI and explicitly adjust the CRUCIBLE demonstration contract. Do not
   bypass ScadaBR with direct dashboard-to-PLC writes while claiming to test it.
4. Add Java/WAR application identity collection: our current software collector
   supports selected Node manifests, Python/Pymodbus metadata and HTTP banners.
   A Tomcat banner alone cannot identify the ScadaBR application version.
5. Update port/context-path handling, discovery expectations, failure tests and
   recorded evidence. Document licenses before redistributing a packaged release.

Recommendation: retain FUXA now. Published use is useful evidence, but changing
SCADA software does not fix an unsupported physical-process model. Adopt ScadaBR
only if reproducing a particular paper or studying that application is an explicit
evaluation objective. Avoid building both options for FYP-1.

## Acceptance checks for a later implementation

- [ ] Parameter/configuration file distinguishes cited structure from chosen values.
- [ ] Filling/draining agrees with the declared volume balance and elapsed time.
- [ ] Upper/lower transitions occur within the declared numerical time-step tolerance.
- [ ] FUXA reads the changing values and its commands affect the controller.
- [ ] Displayed actuator states agree with actual Modbus readback.
- [ ] Stopping communications produces a stale/disconnected display, not valid zeros.
- [ ] Restoring connectivity recovers; reset restores the documented initial state.
- [ ] Existing isolation, lifecycle and discovery/accuracy checks still pass.

These checks concern process integration and factual discovery. No attack planner,
MITRE mapping or security-knowledge creation is added to this phase.

## Source register

Sources reviewed on 1 December 2026. Link each claim to the stated source type;
do not imply that repository or teaching material is a journal paper.

| ID | Reference and primary link | Evidence and limit |
| --- | --- | --- |
| S1 | Teixeira, M. A., Salman, T., Zolanvari, M., Jain, R., Meskin, N., and Samaka, M. (2018). *SCADA System Testbed for Cybersecurity Research Using Machine Learning Approach*. Future Internet, 10(8), 76. [DOI](https://doi.org/10.3390/fi10080076) | Peer-reviewed process-pattern basis; inspect Section 3/Table 2. Hardware, HMI and results are not ours. |
| S2 | Guillen-Mass, J. A., and Magan-Carrion, R. (2026). *Comparative Analysis of ICS Cybersecurity Testbeds Using a Purdue-Aligned Approach*. Electronics, 15(17), 3910. [DOI](https://doi.org/10.3390/electronics15173910) | Peer-reviewed comparative context, including FUXA; a proposed architecture is not a validated CRUCIBLE deployment. |
| S3 | Fraunhofer AISEC. *ot-security-testbed / PLCTestbed*. [Institutional repository](https://github.com/Fraunhofer-AISEC/ot-security-testbed) | Direct implementation evidence for FUXA in research infrastructure; not presented here as a peer-reviewed publication. |
| S4 | De Brito, I. B., and de Sousa, R. T., Jr. (2022). *Development of an Open-Source Testbed Based on the Modbus Protocol for Cybersecurity Analysis of Nuclear Power Plants*. Applied Sciences, 12(15), 7942. [DOI](https://doi.org/10.3390/app12157942) | Peer-reviewed precedent for ScadaBR. Its nuclear process is outside our chosen scope. |
| S5 | UAH/C5 (2017). *Lab 1: Introduction to SCADA Control Systems*. [University-hosted laboratory guide](https://ece.uah.edu/~gaede/capacity_building/teaching/Labs/Watertank/lab01-intro-to-scada.pdf) | Teaching evidence for virtual water/gas examples and ScadaBR/OpenPLC integration; not a journal experiment or permission to copy all supplied model assets. |
| S6 | ScadaBR project. *Official README*. [Repository documentation](https://github.com/ScadaBR/ScadaBR/blob/master/README.md) | Version-dependent runtime/API differences; verify the chosen release, not a fork's advertised feature list. |

## Claims we can and cannot make

After implementing and testing the proposal, say: "A research-informed,
software-emulated tank-control scenario with real Modbus/TCP communication."

Do not claim an exact paper reproduction, oil/gas pipeline physics, plant-calibrated
readings, safety-certified control, standards compliance or commercial-device
equivalence. Papers justify the scenario and component choices; our own tests
must establish what our implementation actually does.

Today only this research/design document has been added. The running FUXA,
controller model, deployed containers and historical checklists have not been
changed by this recommendation.
