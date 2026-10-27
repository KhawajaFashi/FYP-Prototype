# Petroleum-terminal tank scenario: design and evidence

CRUCIBLE FYP-1, 2 December 2026. A software-emulated atmospheric petroleum
receipt/transfer tank, with a native FUXA operator view and real Modbus/TCP.
This replaces the proposed generic water demonstration for the new prepared demo.

## Credible basis and exact limits of attribution

| Source | What we use it to justify | What it does not establish |
| --- | --- | --- |
| [API STD 2350, official publisher scope](https://www.apiwebstore.org/standards/2350) | Atmospheric petroleum storage in refining/pipeline/terminal operations and the importance of preventing overfill | Our numerical limits, implementation compliance or safety integrity. The public description was reviewed, not a full clause-by-clause assessment of the purchased standard. |
| [Alves, Das, Werth and Morris (2018), Computers & Security 77, 531–546](https://doi.org/10.1016/j.cose.2018.05.002) | Modular virtualization of SCADA components and process testbeds, including tank and gas/LPG cases | Our exact petroleum model, equations or parameters. The publisher abstract/description establishes architectural precedent, not reproduction of the complete paper. |
| [Buncefield Investigation, UK government report, Cm. 7491](https://assets.publishing.service.gov.uk/media/5a759a11ed915d6faf2b441b/7491.pdf) | Petroleum overfill is a real operational issue; the report distinguishes gauging from an independent overfill system | Our shared-controller software trip is NOT the physically/electrically independent protection discussed in Recommendations 3–4. |
| [NIST SP 800-82 Rev. 3](https://csrc.nist.gov/pubs/sp/800/82/r3/final) | OT segmentation, controlled communication and separation of functions | That three Docker networks constitute a complete compliant industrial architecture. |
| [Fraunhofer AISEC OT security testbed](https://github.com/Fraunhofer-AISEC/ot-security-testbed) | Institutional precedent for a FUXA/PLC/simulated-process research setup | Peer-reviewed validation of our exact FUXA version or process; this repository states that it is not actively maintained. |

The case is an industry-informed terminal receipt/transfer exercise. It is not a
renamed water-treatment model or a thermodynamic gas-pipeline simulator. A
constant-density inventory balance is applicable to the simplified liquid model;
it does not establish accurate petroleum hydraulics.

## Architecture

```text
Local operator browser: native FUXA Petroleum terminal screen
                  ↕ HTTP/WebSocket, through loopback-only ingress
Control network: uploaded FUXA application
                  ↕ Modbus/TCP, through the configured Modbus conduit
Field network: PLC-101 (SCASS/Pymodbus virtual controller)
                  ↕ internal HTTP sensor/actuator interface, TCP 9001
Field network: separate TK-101 petroleum inventory process

Operations network: read-only operations page → SCADA conduit → same uploaded FUXA
```

There are eight owned services: `tank-process`, `plc`, `modbus-conduit`,
`uploaded-application`, `scada-conduit`, `operations`, and two local HTTP ingress
gateways. Exactly one FUXA runs. No reference FUXA or extra controller product is
introduced. The separate model provides the logical Level-0 process role; it shares
the isolated field network with the Level-1 virtual controller, rather than
emulating a physical sensor bus. The control and operations roles retain their
configured Level-2/Level-3 contexts. There is no claim of a complete company network.

FUXA has no direct connection to the model's HTTP endpoint. Its buttons write
Modbus command coils through the conduit. The controller applies interlocks,
updates the model's actuators, then publishes measurements and actual output
states. FUXA polls those values; its tank bar is driven by the measured level.
The internal HTTP model interface is a simulator coupling, not a claimed field
protocol used by real petroleum instruments.

## Numerical assumptions and control behavior

All values below are CRUCIBLE demonstration choices, not thresholds extracted
from API 2350, Buncefield or a calibrated research dataset.

| Item | Declared assumption |
| --- | --- |
| Tank capacity / reset inventory | 20,000 L / 10,000 L (50%) |
| Receipt pump P-101 rate | 200 L/s while enabled and permitted |
| Transfer pump P-102 rate | 160 L/s while enabled and permitted |
| Automatic cycle | Fill to 70%, transfer down to 30%, repeat |
| High alarm | Level at least 80% |
| Latched high-high interlock | Level at least 90%: stop receipt and close inlet |
| Low-level interlock | Level at or below 10%: stop transfer |
| Trip-reset permissives | Manual mode, receipt request OFF, level at or below 85% |
| PLC loop / FUXA polling | Approximately 0.5 s each, not hard real-time |
| Process actuator watchdog | Three seconds without a controller command: de-energize simulated actuators |

Inventory is integrated from monotonic elapsed time:

`volume_next = volume + (inlet_l_s - outlet_l_s) * elapsed_seconds`

`level_percent = 100 * volume_l / capacity_l`

Bounds are explicit: excess inflow and unserved outflow are accounted for by the
model rather than silently creating or destroying product. Rates are idealized
constants. The process continues according to elapsed time and actuator state
when FUXA is disconnected; it does not depend on a browser animation.

The receipt request can remain ON after a trip while actual pump/flow are OFF.
This distinction demonstrates controller action. In automatic mode the controller
chooses the pumps; manual pump commands apply in manual mode. Clear both manual
requests before enabling the automatic cycle so returning to manual does not
resume an old request.

## Modbus contract

Wire addresses below are zero-based. FUXA's configured numeric addresses are
one-based, so HR0 appears as address `1` with holding-register memory type.
Unit ID is 1. Percent registers use a divisor of 100 in FUXA.

| Wire holding register | Meaning |
| --- | --- |
| HR0 | Level, 0–10000 = 0–100% |
| HR1 / HR2 | Actual inlet / outlet flow, L/s |
| HR3 | Advancing controller scan counter |
| HR4 / HR5 | Automatic low / high setpoints, percent × 100 |
| HR6 / HR7 | High alarm / high-high trip limits, percent × 100 |
| HR8 / HR9 | Inventory / capacity, L |
| HR10 / HR11 | Process tick / map version (2) |

| Wire coil | Meaning |
| --- | --- |
| C0 / C1 | Receipt / transfer requests |
| C2 / C3 | Automatic mode / momentary trip-reset request |
| C8 / C9 | Actual receipt / transfer pump state |
| C10 / C11 | Actual inlet / outlet valve state |
| C12 / C13 / C14 | High alarm / latched high-high trip / low-level alarm |
| C15 / C16 | Process link available / invalid setpoint pair |

The controller republishes actual outputs and fixed limits each scan; UI controls
target command coils, not those outputs. This is not per-register Modbus access
control: ordinary Modbus has no authentication, and this is a lab target. Invalid
low/high pairs retain the last valid pair and set the invalid-settings indicator.

## FUXA project and compatibility

The reproducible project is
`sandbox/scenarios/petroleum-tank/components/fuxa/project.json`, generated by
`npm run tank:project`. It uses native FUXA SVG gauges, indicators and click events,
not a separate website embedded in the HMI. The managed view is `petroleum-terminal`.
The package is `samples/uploaded-fuxa-tank`, using the `fuxa-tank` integration profile.

CRUCIBLE's Add FUXA demo action now stages this prepared petroleum application.
The legacy `fuxa` and generic contract profiles remain available for existing
packages; their saved pipeline records and historical evidence are not converted
silently. The profile chooses the maintained integration contract, not a new user
infrastructure-template feature. Do not expect an arbitrary unconfigured FUXA
upload to acquire this project automatically.

## Limitations and panel wording

There is no pump curve, pipe-friction model, compressible fluid, temperature/density
compensation, hazardous-area hardware, physical level sensor, calibrated tank
geometry or hardware timing validation. The two pumps represent receipt and
transfer functions, not an exact terminal piping design. The software interlock
shares controller/model resources and is not independent, SIL-rated or certified.
There is no API 2350, IEC 61511 or IEC 62443 compliance claim.

Use this explanation: "We selected a petroleum-terminal tank receipt/transfer
case using API's petroleum overfill context and published modular SCADA-testbed
research. We implemented a declared inventory-balance model and a real FUXA-to-PLC
Modbus connection. Our tests establish software behavior and communication; they
do not validate a physical plant or certify the safety architecture."

Source selection does not add AI planning, exploitation or security-knowledge
requirements to this scenario. Existing later-phase modules remain separate.
