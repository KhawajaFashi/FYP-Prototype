Numerical update, 5 December 2026: see [the petroleum parameter ledger](petroleum-tank-parameters.md). Historical evidence below does not by itself verify the new numbers; use the revision-specific tank checklist and evidence.

# FYP-1 current implementation checklist

> December 2026 scenario update: the new default prepared demo is the petroleum terminal tank, with native FUXA controls and a separate process service (eight services). See [current tank design](petroleum-tank-scenario.md), [demonstration](petroleum-tank-demonstration.md) and [tank acceptance checklist](petroleum-tank-checklist.md). The pipeline-specific counts and readings below describe the retained historical demo; they do not describe the new tank.

Scope: deploy a supported application into one fixed, isolated software industrial
environment, establish real protocol communication, demonstrate process effects,
and restore the environment reproducibly. The process uses simple threshold
rules, not pipeline physics. OpenPLC and infrastructure-template selection are not
requirements for the agreed FYP-1 scope.

## Application and deployment

- [x] Native Electron desktop application.
- [x] ZIP/folder intake, review, local storage and duplicate prevention.
- [x] Application-only packages accepted; CRUCIBLE supplies the infrastructure.
- [x] Compatible image/Dockerfile deployment and plain Node/Python packaging recipes.
- [x] Separate owned experiment for each application; repeatable start/stop/delete.
- [x] Versioned Compose, scenario and topology definitions.
- [x] Exactly one FUXA: the uploaded application; seven required services.

## Industrial environment and communication

- [x] SCASS/Pymodbus controller with actual Modbus/TCP communication.
- [x] Pressure, flow, pump demand, valve, alarm and advancing scan counter.
- [x] Separate field, control and operations network zones.
- [x] Fixed Modbus and SCADA conduits between the zones.
- [x] Uploaded application attached to the control zone; support services remain private.
- [x] Prepared FUXA project configures controller addresses and tags automatically.
- [x] Independent PLC readback compared with the uploaded application; reachability and integration remain distinct.

## One connected manual demonstration

- [x] **Open process dashboard** available from the native workspace.
- [x] Dashboard reads the uploaded FUXA for FUXA-adapter packages.
- [x] Explicit uploaded source label; generic adapters have no hidden SCADA dependency.
- [x] Pressure input and pump on/off controls.
- [x] Commands use FUXA native tag-write API and its Modbus connection.
- [x] Success requires fresh controller readback, not just an HTTP response.
- [x] Valve, flow and alarm displayed as controller-calculated outputs.
- [x] High-pressure trip, return to normal, and pump-off/on demonstrated.
- [x] Deployment inspection confirms no reference FUXA or reference access gateway exists.
- [x] Stale/lost readings marked; last-known values distinguished; controls disabled.
- [x] Controller-link and uploaded-FUXA failure/recovery demonstrated.
- [x] Desktop reset restores pressure 5,000, pump on and normal process outputs.
- [x] Graphical dashboard works in the native application viewer and compact layout.

## Isolation, observability and reproducibility

- [x] Owned-resource lifecycle and consistent required-service health.
- [x] Host mounts, privileged containers and unsafe Compose features rejected.
- [x] Non-root users, dropped capabilities, read-only roots and resource limits.
- [x] Operations dashboard retains only its operations-zone network interface.
- [x] Direct field access blocked; permitted controls use the SCADA/Modbus path.
- [x] Controlled host-target access blocked in the upload acceptance checks.
- [x] Pressure bounds, input types, write targets and browser request origin validated.
- [x] Component logs, lifecycle events and connection evidence accessible.
- [x] Confirmed simulation commands logged with source and controller readback.
- [x] Modbus packet capture foundation demonstrated in the preceding infrastructure audit.
- [x] Reset and deletion tested; local uploaded application retained.
- [x] [Manual demonstration steps](fyp1-demonstration.md) documented.

## Acceptance evidence

Recorded results: 57 regression checks passed; 23 current upload/dashboard checks
passed. The current Phase 1 command reruns the same complete workflow. The preceding
22-check infrastructure audit is preserved as historical evidence of the earlier layout. These are saved test results,
not a live availability indicator. Start Docker and CRUCIBLE before demonstrating.


Run `npm test` and `npm run test:upload`. The upload tests use temporary native
libraries, their own backend and unique Docker projects. Their current results are
in [upload-evidence/latest.json](upload-evidence/latest.json); screenshots accompany
the report. The historical standalone infrastructure audit is retained in
[phase1-evidence/earlier-infrastructure-audit.json](phase1-evidence/earlier-infrastructure-audit.json).

The supported fixed-FUXA deployment and communication demonstration are the Phase
1 acceptance target. An application-specific adapter/configuration is still needed
for other software. These results do not establish compatibility with arbitrary
uploads or security against every possible container/kernel escape.

## Deferred or outside the agreed FYP-1 scope

- [ ] General connection-setup wizard and convenient onboarding for many applications.
- [ ] Company-specific infrastructure/template selection and broader enterprise IT assets.
- [ ] Asset discovery/topology-mapping engine and AI attack execution/reporting.
- [ ] Later FastAPI/Python planner integration; Node MVC currently owns deployment.
- [ ] Remote multi-user authentication and production deployment hardening.
- [ ] Confirm upstream SCASS redistribution terms before distributing its code.

OpenPLC is an alternative controller implementation, not a pending mandatory item.
A separate FUXA-authored HMI canvas is optional: the connected graphical process
dashboard supplies the current demonstration. Full upstream SCASS deployment,
commercial vendor equivalence and a physical refinery digital twin are not claimed.
