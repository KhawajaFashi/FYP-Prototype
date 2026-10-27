# Demonstrating the petroleum tank in FUXA

## Start the right application

1. Start Docker Desktop. On first setup, run `npm run tank:build` to build the pinned application, controller, process and gateway images. Then start CRUCIBLE with `npm start` in the primary project.
2. Go to **Sandboxes → Add FUXA demo**. The new record is **FUXA petroleum terminal**.
   Alternatively upload `samples/uploaded-fuxa-tank` using the folder picker,
   save it, stage it and start it. If already staged, reuse the existing record.
3. Choose **Start sandbox** and wait for healthy services and **Application
   communication verified**.
4. Choose **Open application** for the uploaded FUXA. Its home view is
   **Petroleum terminal**. If needed, append `/home` to its opened local address.

The old pipeline demo is a historical record; restarting it does not turn its
pressure register into a tank level. Use the petroleum record. If the desktop was
open during the update, reopen it to load the new built-in demo action.

## Explain the screen

- TK-101 is the simulated atmospheric petroleum product storage tank.
- P-101 receives product into it; P-102 transfers product out.
- The level bar, percentage and inventory are measurements read through FUXA.
- Pump/valve indicators show actual controller outputs, not just button clicks.
- Modbus status `5` means online; `0` or `3` means offline/warning. If the scan
  stops or the link is not online, treat remaining measurements as historical.

Normal communication is: FUXA → Modbus conduit → virtual PLC → separate process
model → PLC registers → FUXA. The separate operations page is read-only; the
operator demonstration takes place in FUXA itself.

## Show real cause and effect

| Action in FUXA | Expected observation | What it proves |
| --- | --- | --- |
| Click **Manual mode**, **Stop receipt**, **Stop transfer** | Both flows zero; initial inventory 50% after reset | Known starting state |
| Click **Start receipt** | Receipt pump indicator on; 200 L/s inlet; level rises roughly 1 percentage point/s | Native HMI write reaches the PLC/model; live telemetry returns |
| Click **Stop receipt** | Inlet flow stops | Stop command is effective |
| Click **Start transfer**, then **Stop transfer** | 160 L/s outlet and falling level, then zero flow | Separate outlet actuation and inventory response |
| Clear both manual requests, then click **Automatic cycle** | Fill toward 70%, then transfer toward 30% | The controller performs automatic inventory control |
| Click **Manual mode**, then **Start receipt** | Filling continues past the automatic high setpoint | Manual mode differs from automatic control |
| Wait until at least 90% | High alarm at 80%; high-high trip then stops actual receipt and closes inlet | A controller interlock overrides an ON receipt request |

Thresholds/rates are lab assumptions, not industry-prescribed operating values.
The high-high trip is software-only, not an independent certified safety system.

## Recover from the trip

1. Click **Stop receipt** and ensure **Manual mode**.
2. Click **Start transfer** to lower the level to 85% or below.
3. Click **Stop transfer**, then **Reset trip**.
4. The trip clears. Receipt can be requested again.

Resetting while receipt is requested, while automatic mode is on, or while level
is above 85% intentionally does not clear the trip.

## Show a communication failure

In Docker Desktop, find the Compose project for this specific petroleum sandbox
and stop its **modbus-conduit** container. Do not stop the platform backend or
another sandbox's container. The FUXA Modbus indicator changes to warning/offline
and the controller scan readout stops advancing. Old measurements may remain
visible; they are not fresh. The read-only operations page rejects stale data.

Restart that same conduit. Wait for status 5 and an advancing scan, then use
CRUCIBLE's **Verify infrastructure connection** action. This proves failure
visibility and recovery, not a claim that the real process would stop on HMI loss.
The controller remains responsible for its process while supervisory access fails.

## Reset and explain the evidence

In CRUCIBLE's sandbox details, expand **Maintenance → Reset environment**.
This resets that sandbox's disposable state, including any edited FUXA project
in its data volume. The prepared native project returns with 50% inventory, both
pump requests off and the trip clear. Reopen the application because its local
host port can change after reset.

The source rationale, register map and limitations are in
[the scenario design](petroleum-tank-scenario.md). Executed results and screenshots
are under `docs/tank-evidence`. Reproduce with `npm run test:tank:model` and
`npm run test:tank`; the integration test uses a separate temporary experiment.
