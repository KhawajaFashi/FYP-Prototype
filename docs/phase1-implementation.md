# Phase 1 industrial sandbox implementation

The upload flow now combines user applications with this fixed infrastructure. See [upload-into-fixed-environment.md](upload-into-fixed-environment.md) for the current user workflow and verification contract. Users no longer need to upload topology or scenario files.

Decision date: 25 November 2026. Scope: Model A, a fully emulated oil and gas
IT/OT training environment. No connections to physical industrial infrastructure.
Node owns the sandbox lifecycle; Python FastAPI remains a later planner service.
MiniStack is optional under the `cloud` Compose profile and is not an MVP dependency.

## Selected software

| Choice | Reason and limits |
| --- | --- |
| FUXA 1.3.6-3032 | Selected SCADA software under test. MIT licensed, native Docker image, Modbus/TCP support. Existing SCASS FUXA deployment makes it the smaller integration. The base image is pinned by digest in its Dockerfile. |
| Scada-LTS | Explored alternative; introduces its own database and Java/Tomcat deployment. Retained outside the chosen scenario; not required alongside FUXA. |
| SCASS Python PLC/IED approach | The actual `General-PLC/code/modbus_server.py` component is imported from the user's SCASS checkout and used as the server. CRUCIBLE supplies separate data blocks, the pipeline scan loop and health endpoint. Source hash and origin are recorded in `scass-provenance.json`. |
| OpenPLC | Not part of this scenario. The selected virtual PLC meets the emulation requirement; this does not claim IEC 61131 program execution, vendor PLC equivalence or OpenPLC deployment. |

The commercial vendor products from the proposal were references, not deployed
targets. This implementation makes no claim to test Emerson, Yokogawa or Honeywell
software. SCASS upstream's local checkout contains no explicit license file;
its source provenance is retained. Confirm redistribution terms before distributing
upstream SCASS code outside this local research prototype.

Requirements: Windows Docker Desktop with Linux containers and Docker Engine
supporting isolated bridge gateways, Compose v2, Node.js 22+, and the local SCASS
checkout. The audit host ran Docker Engine 29.9.2. No industrial hardware is needed.
Each target service has a 512 MB memory, one CPU and 128-process limit; each HTTP
entry point has 128 MB, half a CPU and 64 processes. Reserve several GB for Docker
and image builds. A universal industrial software installer is not provided.

## Architecture

```mermaid
flowchart LR
  Desktop[Electron workspace] --> API[Node MVC backend]
  API --> Docker[Docker lifecycle and deployment policy]
  Operator[Restricted scenario viewer] --> Edge[Trusted loopback HTTP entry point]
  Edge --> Ops[Level 3 operations portal]
  Ops --> FUXA[Level 2 uploaded FUXA]
  FUXA -->|Modbus TCP 502| PLC[Level 1 SCASS PLC and process]
```

`sandbox/scenarios/oil-gas-pipeline` contains Compose, topology, scenario definitions
and component sources. The Level 1 `field`, Level 2 `control`, and Level 3
`operations` zones are separate isolated bridge networks. The PLC, FUXA and operations portal each have an interface only in their own zone.
A fixed TCP 502 conduit connects control to field; a fixed HTTP conduit connects
operations to SCADA. Both have kernel IP forwarding disabled. They forward only
to their configured upstream service and port. There is no transparent router
between zones. Level 3 connections to either the PLC or the control-side Modbus
conduit must fail; access through the SCADA application remains permitted.

This is a simplified Purdue representation, not a complete plant architecture.
Docker allocates the subnets to avoid clashes; stable service names provide
predictable addressing. The topology file describes the chosen scenario, while
actual network membership is enforced by the sanitized Compose configuration.
The MVP does not interpret arbitrary topology policy languages.

Macvlan from upstream SCASS is deliberately replaced with isolated bridges because
Docker Desktop on Windows does not support that deployment model. CRUCIBLE uses
the selected SCASS Modbus component and architecture subset, not the full upstream
microgrid, physical ABB setup, attack nodes or vulnerable legacy images.

Only maintained HTTP entry points receive an ingress-network interface. They
forward to a fixed scenario service, disable IP forwarding and publish an assigned
port on `127.0.0.1`. Application/PLC/SCADA services receive no external network.
The ingress network itself is an intentional management boundary, not an isolated
target network. Do not count it as an OT zone. Arbitrary TCP, UDP and Modbus host
publishing are outside the current MVP; Modbus stays inside the sandbox.

## Industrial process and registers

All protocol addresses below are zero-based. FUXA uses one-based tag addresses.

| Item | Address | Baseline and behavior |
| --- | --- | --- |
| Pressure | Holding register 0 | 5000 kPa; simulated input writable for controlled tests |
| Flow | Holding register 1 | 600 m3/h with pump demand and open valve; otherwise zero |
| Trip threshold | Holding register 2 | 8000 kPa |
| PLC scan | Holding register 3 | Advances once per second, wraps at 65536 |
| Pump demand | Coil 0 | On initially |
| Valve open | Coil 1 | Open normally, closes on high pressure or no pump demand |
| High-pressure alarm | Coil 2 | Set when pressure reaches the trip threshold |

The scan loop implements a deterministic educational process; it is not a physical
pipeline dynamics model or a certified safety controller. FUXA reads the registers
and coils through actual Modbus TCP. The operations dashboard displays readings
obtained from FUXA rather than contacting the PLC directly. The FUXA editor exposes
the configured tags. A counter-progress health check detects stale PLC data even
when the SCADA web server is still answering.

## Deployment and use

From the project root:

```powershell
npm ci
npm --prefix frontend ci
$env:SCASS_ROOT = 'C:\Users\ZBOOK\Documents\FYP\FYP Testing\SCASS'
npm run industrial:build
npm start
```

Open Sandboxes, select **Add pipeline scenario**, then **Start sandbox**. The
scenario opens through the desktop's **Open fuxa** and **Open operations** buttons.
These use a separate, unprivileged viewer without the desktop IPC bridge. Viewer
network requests are restricted to that service's assigned local endpoint.

Builds of maintained components may download base images and pinned dependencies.
That preparation happens before isolated execution. Scenario containers do not
need internet access. Source provenance is recorded when building; keep the image
artifacts used by an experiment when exact build reproduction matters.

## API and runtime lifecycle

| Endpoint | Purpose |
| --- | --- |
| `GET /api/scenarios` | List maintained scenarios |
| `POST /api/scenarios/oil-gas-pipeline/stage` | Stage the maintained industrial package |
| `POST /api/packages/stage` | Stage a user package without executing it |
| `GET /api/sandboxes` | List packages and observed runtime states |
| `POST /api/sandboxes/:id/start` | Validate policy, start required services and observe health |
| `POST /api/sandboxes/:id/stop` | Save logs, stop and remove owned runtime containers/networks |
| `POST /api/sandboxes/:id/reset` | Stop, remove runtime volumes and recreate the baseline |
| `GET /api/sandboxes/:id/runtime` | Observe all required services, including stopped containers |
| `GET /api/sandboxes/:id/logs` | Retrieve bounded per-component logs and persist a snapshot |
| `DELETE /api/sandboxes/:id` | Verify ownership, stop/remove runtime data, then delete package files |

`running` requires every required service to be running and healthy. Missing,
unhealthy or partially failed components are `degraded`. Running applications
without a health check are `unverified`. Docker observation errors are `unknown`,
not stopped. Failed startup is `failed`; errors are not silently discarded.

Per-sandbox queues serialize start/stop/reset/delete. Generated project names use
the full UUID. Containers, networks and volumes carry ownership labels. A conflict
never deletes another application's container. Old runtimes with truncated project
names and no ownership labels are blocked with `LEGACY_RUNTIME`; inspect and
migrate/remove them explicitly. Existing saved packages are not silently migrated
or deleted by this change.

Reset preserves the uploaded source and audit snapshots, but deletes the scenario
volumes. PLC state is in memory; FUXA configuration/history is in its named volume.
A reset restores the versioned baseline. Stop alone preserves FUXA data. Logs are
snapshotted under `<sandboxRoot>-runtime/<id>/evidence` before down/reset/delete.
Removing a local application library copy is still separate from backend deletion.

## Deployment policy and its boundaries

Raw YAML is parsed before Compose. Unknown fields, includes, extends, environment
file references/interpolation, host mounts, devices, capabilities, external
networks, host PID/network modes and fixed container names are rejected. Builds
stay within the package, run without a build network, and receive per-project image
names. They cannot overwrite the maintained entry-point image. Containers run as
1000:1000 with a read-only root, dropped capabilities, no-new-privileges, bounded
temporary storage, CPU/memory/PID limits and bounded Docker logs.

Source-service networks are private/internal with isolated gateways. External DNS
forwarding is disabled for target services; local Docker service-name resolution
remains available. Only project-scoped local named volumes are accepted. Runtime
volumes cannot mount host system directories. The Docker socket belongs to the
trusted control backend, never to target services or the scenario viewer.

The threat model is a local single-user research workstation with a trusted Docker
daemon/control plane, maintained gateway image and administrator. Containers share
the Linux VM kernel: this does not claim protection against Docker/kernel escapes,
malicious host administrators or arbitrary remote multi-tenant workloads. Use a
dedicated disposable VM/daemon for hostile software beyond this evaluated scope.
The loopback control API does not yet provide remote-user authentication.

## Packaging compatible applications without a Dockerfile

```powershell
npm run package:app -- C:\path\to\node-app node server.js C:\output\app.zip
npm run package:app -- C:\path\to\python-app python app.py C:\output\app.zip
```

The recipe adds a Dockerfile and Compose manifest. Applications must run on Linux,
listen on `0.0.0.0:8080` (or honor `PORT=8080`) and use writable `/tmp` or approved
named volumes. For Node dependencies provide `package-lock.json` and an `npm-cache`
prepared for offline `npm ci`; installation scripts are disabled. For Python,
provide pinned `requirements.txt` and compatible wheels in `wheels/`. Dependency
downloads occur during trusted preparation, not in the isolated runtime/build.
The acceptance test packages a plain Node application and verifies its HTTP output.

Linux-compatible prebuilt images and existing Dockerfiles remain supported when
their Compose files satisfy policy. Windows installers, kernel drivers, hardware
dongles, arbitrary GUI applications and commercial products with unsupported
licensing/runtime requirements are not automatically containerized by a wrapper.
New uploads are attached to the fixed control zone automatically. The user supplies
only the application package; it cannot join a different sandbox's network.

## Verification and evidence

```powershell
npm test
npm --prefix frontend run test:desktop
npm run test:phase1
```

The current `test:phase1` command runs the complete native upload and industrial
workflow and saves the current result in `docs/phase1-evidence/latest.json`.
It uses temporary libraries/backends and unique owned Docker projects. It covers
PLC-only generic uploads and the seven-service single-FUXA experiment, controller
readback, pressure/pump UI controls, stale data, application failure, recovery,
segmentation, reset and cleanup. `test:upload` runs the same workflow directly.

The earlier standalone infrastructure audit is preserved in
`docs/phase1-evidence/earlier-infrastructure-audit.json`. Its Modbus packet capture
remains historical evidence of the capture mechanism. It is not described as a
fresh run of the retired reference-SCADA layout. The original observer was a
short-lived trusted audit container with NET_RAW, with no host mounts or socket;
target containers did not receive packet-capture capabilities.

Primary references: [FUXA](https://github.com/frangoteam/FUXA),
[SCASS](https://github.com/NS-unina/SCASS),
[PyModbus](https://pymodbus.readthedocs.io/en/v3.6.9/),
[Docker isolated bridge gateways](https://docs.docker.com/engine/network/drivers/bridge/),
and [Docker daemon security](https://docs.docker.com/engine/security/).

## Uploaded FUXA process dashboard

For the FUXA adapter, generated runtime configuration redirects the SCADA conduit to the uploaded service. Operations reads its native tags and writes only bounded pressure/pump inputs through its native write API. The PLC calculates valve, flow and alarm. There is no reference FUXA, reference HTTP entry point or reference health dependency. Generic non-SCADA applications receive PLC connectivity without a FUXA-specific dashboard. The built-in demo stages the same prepared FUXA upload. See [fyp1-demonstration.md](fyp1-demonstration.md).
