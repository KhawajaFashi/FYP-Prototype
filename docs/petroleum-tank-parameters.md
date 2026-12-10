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

# Where the petroleum-tank numbers come from

Numerical revision: `buncefield-derived-v2`, 5 December 2026.

This is a **Buncefield-informed educational storage-tank model**, not a reconstruction
of Tank 912 or a certified tank design. We use one documented petroleum case for
capacity and receipt rates. We calculate our own software thresholds, and name the
remaining laboratory choices explicitly.

## Published case data

Kooi, Spoelstra and Uijt de Haag, *Evaluation of the Dutch QRA directives for
storage and transportation of flammable liquids*, RIVM Report 620550001/2010,
[Appendix E, printed p.105, PDF page 106](https://www.rivm.nl/bibliotheek/rapporten/620550001.pdf),
reports Tank 912's nominal volume as **6,000 m³**, receipt around **550 m³/h**,
and a later increase to **890 m³/h**. These are incident-specific reported values,
not universal petroleum-industry ratings. We use a constant 550 m³/h normal receipt;
890 m³/h is the calculation basis for headroom, not a second operating mode.

The primary investigation also reports those receipt rates: *Buncefield Major
Incident Investigation: Initial Report*, timeline, printed p.7, reproduced on PDF
page 105 of [MIIB Final Report Volume 2a](https://www.icheme.org/media/13923/buncefield-miib-final-report-volume-2a.pdf).
It does not establish our transfer-pump rate or reset/automatic settings.

## Parameter ledger

| Parameter | Implemented value | Attribution |
| --- | --- | --- |
| Nominal tank capacity | 6,000 m³ = 6,000,000 L | RIVM case data |
| Normal receipt | 550 m³/h = 152.777777… L/s | RIVM case data; unit conversion |
| Headroom calculation rate | 890 m³/h | Higher receipt reported in the same case; not a verified engineering maximum |
| Transfer rate | 550 m³/h | Lab choice: symmetric transfer for an easily demonstrated inventory balance; not Tank 912 pump data |
| Model critical ceiling | 6,000 m³ / 100% | Lab abstraction equating nominal capacity with the model ceiling; actual critical-high geometry is not known |
| HH software-trip margin | 15 simulated minutes at 890 m³/h | Selected educational response-time basis; see below |
| High-warning margin | 30 simulated minutes at 890 m³/h | Lab choice: twice the selected 15-minute margin |
| High warning | 92.58% / 5,554.8 m³ | Derived and rounded down |
| Latched HH software trip | 96.29% / 5,777.4 m³ | Derived and rounded down |
| Initial/reset inventory | 3,000 m³ / 50% | Lab choice |
| Automatic operating band | 30–70% | Lab choice, deliberately below the warning |
| Low-level transfer cutoff | 10% | Lab choice; no claim about physical pump suction requirements |
| Trip reset | Manual mode, receipt OFF, level ≤90% | Lab choice for hysteresis below the warning |
| Inventory time scale | ×360, one wall second = six simulated minutes | Lab choice for a short demonstration |
| Controller/poll interval; actuator watchdog | ~0.5 wall seconds; 3 wall seconds | Software implementation choices, not petroleum-response specifications |

## Why these calculated limits?

[Emerson, *The Complete Guide to API 2350, 5th Ed.*](https://www.emerson.com/content/dam/emerson/es/measurement-instrumentation/technical/products/tank-gauging-systems/documents/dl-rmt-tank-gauging-81138.pdf),
printed/PDF p.17, Table 2, describes a **15-minute default HH response time for
Category 3**. We borrow that duration for an educational volume-margin calculation.
We have not demonstrated Category 3 equipment, independent protection, validated
shutdown time or API 2350 compliance. The earlier high warning at twice that
duration is our choice, not another requirement from that table. The guide's
levels-of-concern discussion on pp.14–17 and setpoint checklist on p.46 provide
the context for relating receipt rate, available volume and response time.

Using a constant-volume inventory approximation:

`required headroom (m³) = receipt rate (m³/h) × response minutes / 60`

`threshold (%) = 100 × (6,000 − required headroom) / 6,000`

- HH: `890 × 15/60 = 222.5 m³`; raw threshold `96.291666…%`.
  Floor to **96.29%**, leaving **222.6 m³**, slightly more than 15 minutes at 890 m³/h.
- Warning: `890 × 30/60 = 445 m³`; raw threshold `92.583333…%`.
  Floor to **92.58%**, leaving **445.2 m³**.

These are **our calculated settings**, not historic Buncefield alarm settings and
not percentages prescribed by API. Nominal volume is not a verified overflow
volume. A real design would need tank calibration, roof/overflow limits, worst-case
receipt, valve closure dynamics, tolerances and an appropriate independent safety
system. The software applies the HH trip on the next PLC scan, so the displayed
level may finish slightly above 96.29%; the setting is not a perfectly instantaneous
physical cutoff.

## Real units and accelerated time

The model integrates litres using the converted physical rates. Its Modbus map
version is **3**: flow registers contain **m³/h** and inventory/capacity registers
contain **m³**, avoiding UInt16 overflow from six million litres. Level remains
percent ×100. Whole-m³ telemetry is rounded; internal inventory retains fractions.
HR12 reports the configured time multiplier; HR13 reports the 890 m³/h calculation
basis. FUXA displays the units and the ×360 label. Network polling, connection
timeouts and watchdogs are never sped up.

At 550 m³/h, an empty 6,000 m³ model would need about **10.91 simulated hours**
without interlocks. Ten wall seconds at ×360 represent one simulated hour and
therefore add **550 m³**, or about **9.17 percentage points**. Time acceleration
demonstrates software behavior; it is not a plant-response timing validation.
For unaccelerated inventory, set `simulation_time_scale` to `1`, regenerate the
FUXA project, rebuild the versioned images, and stage a fresh demo. Do not change
the flow rate merely to make the animation faster.

## Migration and limits

The revised PLC, operations and FUXA images have the tag `phase1-buncefield-v2`.
Create a **new** prepared demo (or upload the updated sample folder). Existing
records and their saved FUXA views retain their old deployment definitions; they
are not silently converted. The bootstrap rejects a managed project version
mismatch instead of treating old litre registers as cubic metres. Export any
user-edited FUXA project before an explicit import/reset. Reset is destructive
to that record's disposable project volume.

We do not model vapour release, fire, explosion, pump curves, tank geometry,
temperature compensation or independent safety hardware. We deliberately retain
functioning software interlocks, rather than reproducing the historical failure.

For the panel: "Our capacity and receipt rates come from a government petroleum
case study. We calculate alarm headroom using a published response-time approach.
The transfer rate and demonstration controls are declared lab assumptions. FUXA
really communicates with our controller over Modbus, but the process is a
simplified software inventory model, not a certified reproduction of a terminal."
