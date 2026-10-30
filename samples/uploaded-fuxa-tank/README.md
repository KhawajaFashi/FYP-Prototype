Numerical revision `buncefield-derived-v2`: 6,000 m³ tank; 550 m³/h receipt; calculated warning 92.58% and HH software trip 96.29%; explicitly accelerated inventory time ×360. Transfer rate, reset and automatic settings are lab choices. See `docs/petroleum-tank-parameters.md`. Use a fresh record; older saved projects use different Modbus units.

# Prepared FUXA petroleum terminal

Upload this folder to CRUCIBLE, save, stage and start it. It selects the maintained fuxa-tank integration contract and the petroleum-tank-v1 infrastructure. No custom application source changes are needed.

The image installs the native Petroleum terminal project at first start. Use FUXA itself for receipt/transfer pump controls. See docs/petroleum-tank-demonstration.md and docs/petroleum-tank-scenario.md in the primary project for sources, parameters, units and limitations.
