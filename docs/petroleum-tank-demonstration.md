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

# Demonstrating the petroleum tank in FUXA

## Start the right application

1. Start Docker Desktop. On first setup, run `npm run tank:build` to build the pinned application, controller, process and gateway images. Then start CRUCIBLE with `npm start` in the primary project.
2. Go to **Sandboxes → Add FUXA demo**. The new record is **FUXA petroleum terminal (study v2)**.
   Alternatively upload `samples/uploaded-fuxa-tank` using the folder picker,
   save it, stage it and start it. Use a fresh record built from the revised `phase1-buncefield-v2` images; old records keep their old numerical contract.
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
- The level bar, percentage and inventory (m³) are measurements read through FUXA.
- The header states ×360: one real second represents six simulated minutes. Flows retain their physical m³/h units.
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
| Click **Start receipt** | Receipt pump indicator on; 550 m³/h inlet; level rises roughly 0.917 percentage points per wall second at ×360 | Native HMI write reaches the PLC/model; live telemetry returns |
| Click **Stop receipt** | Inlet flow stops | Stop command is effective |
| Click **Start transfer**, then **Stop transfer** | 550 m³/h outlet and falling level, then zero flow | Separate outlet actuation and inventory response |
| Clear both manual requests, then click **Automatic cycle** | Fill toward 70%, then transfer toward 30% | The controller performs automatic inventory control |
| Click **Manual mode**, then **Start receipt** | Filling continues past the automatic high setpoint | Manual mode differs from automatic control |
| Wait until at least 96.29% | High warning at 92.58%; high-high trip then stops actual receipt and closes inlet | A controller interlock overrides an ON receipt request |

Capacity/receipt come from a petroleum case study; warning/trip are our calculated headroom limits. Transfer, reset, auto band and ×360 time are lab choices. See [the source ledger](petroleum-tank-parameters.md).
The high-high trip is software-only, not an independent certified safety system.

## Recover from the trip

1. Click **Stop receipt** and ensure **Manual mode**.
2. Click **Start transfer** to lower the level to 90% or below.
3. Click **Stop transfer**, then **Reset trip**.
4. The trip clears. Receipt can be requested again.

Resetting while receipt is requested, while automatic mode is on, or while level
is above 90% intentionally does not clear the trip.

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
are under `docs/tank-evidence/buncefield-v2`. Reproduce with `npm run test:tank:model` and
`npm run test:tank`; the integration test uses a separate temporary experiment.
