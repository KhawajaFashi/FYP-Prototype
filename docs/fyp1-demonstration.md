# FYP-1 demonstration: the uploaded FUXA and simulated equipment

> Superseded for the new prepared demonstration on 2 December 2026: use the [petroleum terminal scenario](petroleum-tank-scenario.md) and [current demonstration guide](petroleum-tank-demonstration.md). The text below is preserved as historical proposal/demo context.

This demonstrates a software application communicating with a small emulated
industrial environment. It is a threshold-based educational process, not validated
pipeline physics or real equipment. OpenPLC is not an acceptance requirement.

## Start the demonstration

1. Open CRUCIBLE and go to Sandboxes.
2. Open **Uploaded FUXA - fixed environment** (or stage `samples/uploaded-fuxa`).
3. Start it if stopped. All seven required services should become healthy.
4. Click **Open process dashboard**.
5. Confirm **Data source: Uploaded FUXA** and **Live connection**.

The dashboard opens as a native Electron application window. It has no access to
the CRUCIBLE filesystem/IPC bridge. No separate browser is required.

## Demonstrate cause and effect

| Action | Expected observed result |
| --- | --- |
| Apply 5,000 kPa; turn pump on | Valve open, flow 600 m³/h, alarm clear |
| Apply 9,000 kPa | Pressure reaches 9,000; alarm active, valve closed, flow zero |
| Apply 5,000 kPa again | Alarm clears; valve opens and flow returns if pump demand is on |
| Turn pump off at 5,000 kPa | Pump requested off, valve closed, flow zero; high-pressure alarm stays clear |
| Turn pump on | Valve opens and flow returns |

Pressure and pump demand are simulation inputs. Valve, flow and alarm are outputs
calculated by the controller. The display does not invent those outputs locally.
A confirmed command means FUXA read back the requested input on a fresh scan; the
other outputs may take another polling cycle to appear. Wait for readings to settle.

Pressure is measured in kilopascals (kPa); flow in cubic metres per hour (m³/h).
The scan is a counter, not a physical measurement. Inputs are limited to whole
pressure values between 0 and 20,000 kPa and an explicit pump on/off request.
Only change the controls in this isolated software experiment.

## What happens underneath

```text
Dashboard in operations zone
  -> HTTP through the existing SCADA conduit
Uploaded FUXA in control zone
  -> native Modbus/TCP through the Modbus conduit
Simulated PLC in field zone
  -> evaluates its control rule once each second
Uploaded FUXA reads back process tags
  -> dashboard shows the current values
```

The operations service has no direct interface in the control or field zones.
It does not have a Docker socket or host mounts. Its command route forwards only
pressure/pump writes to the selected FUXA, never arbitrary tags or destinations.

The uploaded FUXA is the only SCADA instance. The assembler points the SCADA
conduit at that selected service. Verification independently reads PLC registers,
checks the uploaded FUXA scan advances, and compares its actual readings.
There is no reference SCADA or comparison dependency.

Generic non-SCADA packages receive the PLC/Modbus environment without an extra
FUXA, SCADA conduit or operations dashboard. Their own verification endpoint can
confirm controller reads. The graphical controls are specific to the FUXA adapter.

## Demonstrate connection failure and recovery

In Docker Desktop, select this experiment's **modbus-conduit** container and stop
it. Do not stop unrelated containers or the CRUCIBLE backend. Within a few seconds,
the dashboard should show **Connection lost**, disable controls and mark the cards
as last-known values. Start the same container again; fresh readings and controls
should return automatically.

Alternatively stop the uploaded application container to demonstrate FUXA failure.
The independent PLC read should still work, while the uploaded SCADA check and
dashboard correctly report connection loss.

## Reset and logs

Close the dashboard, return to CRUCIBLE, expand **Maintenance** and choose
**Reset to baseline**. Confirm the reset, wait for startup and reopen the dashboard.
Pressure should be 5,000, pump demand on, valve open, flow 600 and alarm clear.
Reset discards this experiment's saved runtime data; the original upload is kept.

Confirmed dashboard commands appear in the operations container logs with the
source, input, controller readback and time. **Maintenance -> View logs** retrieves
component logs. Connection checks and lifecycle events are also persisted.

## Acceptance evidence

Run `npm test` and `npm run test:upload`. The tests use temporary libraries and
unique owned Docker projects. They do not change the demonstration's inputs.
The FUXA workflow covers native upload/start, pressure and pump UI controls,
independent PLC readback, the absence of any reference SCADA, invalid controls, stale
values, component recovery, retained segmentation, native reset and compact layout.
Results and screenshots are saved in `docs/upload-evidence`.

Isolation checks concern controlled local targets and selected denied paths. They
are evidence for this local research configuration, not a guarantee against every
container/kernel escape or a claim about a real company's network.

## Upgrading an earlier nine-service experiment

Start the existing fixed-industrial FUXA record after updating CRUCIBLE. Owned
retired reference containers and their reference data volume are removed, while
the uploaded FUXA volume is retained. Resource ownership must match before cleanup.
Logs are saved before retired services are removed. No reset is needed to upgrade.
Older standalone built-in records are not silently relaunched; use Add FUXA demo
to stage the current prepared upload instead.
