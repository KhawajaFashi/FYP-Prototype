Current engine update: see [Nmap integration and workspace](phase2-discovery-tools.md). The new default uses Nmap TCP connect scans plus the HTTP/Modbus and metadata adapters described below. Pipeline-specific counts below are historical; the current tank has eight services.

# Phase 2: asset discovery and topology mapping

Phase 2 describes the managed experiment: its assets, installed software/version
evidence, network membership and communication paths. The output is factual context
for the next phase. Security knowledge, MITRE ATT&CK mapping and AI reasoning
are deliberately outside this phase.

## How to use it

1. Open CRUCIBLE and start the existing uploaded FUXA environment.
2. Open the sandbox details and click **Discover assets**.
3. Wait for **Discovery completed** (a few minutes at most for the bounded plan).
4. Review the asset counts, topology, communication paths and inventory.
5. Expand **All read-only reachability checks** to inspect individual outcomes.
6. Choose **Export JSON** to save the report through the native file dialog.
7. Use **View topology** to reopen saved results. Rediscover after changing or
   resetting the environment; old results are retained and marked outdated.

In the current FUXA scenario, seven inventoried assets means five industrial
services and two management access gateways. These are software components, not
seven physical industrial machines. The graph focuses on industrial services;
the inventory lists the management gateways separately.

## Evidence types

| Evidence | What it establishes | What it does not establish |
| --- | --- | --- |
| Docker runtime inventory | Owned containers, state, image references, actual IPs and network membership | Blind discovery of an unknown company's network |
| Configuration | Intended service roles, Purdue assignment, forwarding targets and device settings | That a connection is working or a program/version was fingerprinted |
| Read-only probe | TCP reachability, HTTP response, or an actual Modbus register/exception response from one source at capture time | Normal application traffic, firewall policy, vulnerabilities or attack success |
| Installed metadata | Package identity/version from fixed manifests or Python distribution metadata; installed interpreter version | Authenticated binary provenance, an exhaustive software inventory, or proof that an installed library is being used |
| HTTP identity header | Software/version claimed by Server or X-Powered-By | Independently verified product identity; banners may be hidden or misleading |
| Established socket observation | An IPv4 TCP connection existed in a source namespace before its discovery probes ran | Complete traffic history, message contents or continuous monitoring |

Purdue levels are labels taken from the maintained field/control/operations
network configuration. Runtime membership and IP addresses are inspected. Private
supporting application networks have no automatic Purdue level assignment.

Image version labels and HTTP server banners retain their respective provenance.
A project configuration version is not treated as a software version, and an
unknown product version stays unknown. FUXA device configuration includes only
selected device IDs/names, protocol, endpoint hostname/port, enable state and tag
count. Credentials, full project objects and container environment are not exported.

## Scope and execution

The API takes a sandbox ID, not a host, subnet, port list or command. Requests
attempting to supply discovery targets are rejected. The backend checks ownership
of the project's containers and networks before constructing a probe plan. A
foreign network attachment cancels discovery. Management ingress addresses, host
ports, host addresses, public IPs and arbitrary DNS names are never active targets.

Active checks use owned, internal, private IPv4 addresses. Candidate ports come
from image/deployment metadata plus the small initial list 502, 1881, 8080 and
9000. This is not a scan of every port. There are at most twelve origin containers,
96 candidate endpoints per full-matrix origin and eight concurrent checks in each
probe. TCP timeout is 800 ms; each maintained probe has a 45-second overall limit.
Truncation, unavailable socket information and incomplete probes produce a partial
report rather than an invented complete result.

One representative origin is selected for each available industrial zone, with
the uploaded application preferred for control. Conduits also check their owned
configured forward targets. Other origins collect socket observations only.
Origins can have multiple interfaces; actual membership is retained in the report.

Each short-lived probe shares only its owned origin's network namespace. It uses
the maintained Node image, its own process namespace, user 1000, a read-only root,
no Linux capabilities, no new privileges, memory/CPU/PID limits and no mounts or
Docker socket. HTTP requests are limited to common HTTP ports and the configured application HTTP port; other open ports remain TCP-only. HTTP requests do not follow redirects. Network probes use only GET requests and Modbus
function 3 reads; discovery does not change pressure, pump demand or
application configuration. Source device settings never expand the probe targets.

The probes read IPv4 established sockets from `/proc/net/tcp` before sending their
own requests. Reverse ephemeral connections are excluded when matching known
service endpoints. This complements the separate Phase 1 packet-capture mechanism;
it does not replace packet capture or prove all ordinary communication was seen.

## Software identification

`discovery-software.mjs` collects installed identity with fixed Docker exec argv
under user 1000. It reads only four known Node package-manifest paths (including
FUXA's server manifest), the installed Node/Python interpreter version and Pymodbus
distribution metadata. It never enumerates environment values, searches the whole
filesystem, installs dependencies or imports the application. Node preload options
are cleared; Python uses isolated mode without site startup customizations.
Unsupported paths/runtimes, unreadable metadata and stopped containers produce
unknown/unavailable entries, not a backend-unavailable message.

FUXA is identified from package `fuxa-server`, currently `1.3.6-3032`. Pymodbus
`3.6.9` is a library supporting the simulated PLC, not a physical PLC model/vendor.
The custom dashboard and gateways have an installed Node.js runtime; without an
application package/version they retain an unknown application version.

Each `asset.software.entries[]` record contains `name`, nullable `version`, `kind`
(application/runtime/library/http_component), `source`, `confidence` and `evidence`.
HTTP evidence can include an endpoint ID. Interpreter output has direct provenance;
package manifests and HTTP headers are reported metadata, not signed binary
fingerprints. Conflicting reports are retained rather than silently overwritten.
Older snapshots without software fields remain readable but must be rediscovered
to obtain new identification evidence.

## Implementation

- Routes/controllers validate requests and call the discovery service.
- `discovery-inventory.mjs` whitelists Docker metadata, validates network scope,
  computes a runtime fingerprint and builds the bounded plan.
- `backend/probes/discovery.mjs` performs the maintained read-only checks.
- `discovery-graph.mjs` normalizes observations and keeps configuration, probes
  and existing sockets as different evidence types.
- `DiscoveryModel` atomically publishes immutable run files and the latest-run
  pointer outside disposable container filesystems.
- `DiscoveryService` uses the same per-sandbox lifecycle queue as start, reset and
  deletion, preventing those operations from racing discovery.
- Electron's main/preload bridge exposes specific operations and native JSON
  export. The renderer has no filesystem, Docker or arbitrary IPC access.

Snapshots are stored under `<sandboxRoot>-runtime/<id>/discovery`. A versioned JSON
schema contains assets, networks, links, observations, configurations, provenance,
limits, warnings and timestamps. History lists the latest twenty runs without
removing older evidence. The JSON graph is available for later planner input;
there is no separate Neo4j service in this first milestone.

A reset preserves historical discovery. Container/network/state changes and an
age over five minutes mark results outdated. The fingerprint is not continuous
monitoring: changes inside an application, device configuration or firewall may
require rediscovery even if container IDs remain the same. If Docker cannot be
checked, the report is explicitly historical with runtime availability unknown.

## API

- `POST /api/sandboxes/:id/discovery` — run managed discovery, with no custom targets.
- `GET /api/sandboxes/:id/discovery/latest` — latest snapshot with stale-state check.
- `GET /api/sandboxes/:id/discovery/history` — saved run summaries.

A staged/stopped environment cannot be discovered until started. Existing saved
results remain readable while stopped. A partial report describes missing evidence;
it is not evidence that every unreachable endpoint is forbidden by policy.

## Verification

`npm test` covers software evidence normalization, accuracy scoring, scope enforcement, metadata/secret exclusions, evidence labels,
immutable persistence, malformed pointers, stale-state handling, shared lifecycle
ordering and safe native rendering. `npm run test:phase2` uses a separate backend,
local library and seven-service FUXA experiment. It tests native discovery/export,
actual Modbus/HTTP results, failed reachability, unchanged process state, failed
application rediscovery, persistence and re-discovery after reset. Results and
screenshots are stored under `docs/phase2-evidence`. `npm run test:phase2:accuracy`
adds separately authored HTTP/TCP fixtures and verifies hidden versions, misleading
page titles and stopped-service behavior.

## Phase boundary and remaining scope

The maintained FYP-1 scenario now has tested asset, topology and software/version
context. Use a fresh exported snapshot as next-phase input. Consumers should retain
source, capture time, stale/partial state and unknown values. They must not turn
configured paths into observed traffic or runtime versions into application versions.

Security knowledge, vulnerability matching, MITRE ATT&CK for ICS and AI attack
planning belong to the next phase. This phase neither assigns security findings
nor executes attacks. Additional software/protocol collectors, broader network
coverage and a topology-diff UI are optional extensions if scope expands.

See [accuracy evaluation](phase2-accuracy.md) and the [current checklist](phase2-checklist.md).

