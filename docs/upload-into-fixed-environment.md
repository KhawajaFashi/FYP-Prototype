# Uploading an application into the fixed industrial environment

For FYP-1, CRUCIBLE supplies one maintained oil and gas pipeline layout. The user
uploads an application, not the company infrastructure. Each application sandbox
receives its own isolated copy of the same layout, so tests and resets cannot
change another application's environment. There is no template selection step.

## User workflow

1. Open CRUCIBLE and choose Add application.
2. Select a ZIP or project folder containing application files and a Compose file.
3. Review and save the application locally. Nothing executes at this point.
4. Select Stage package to send it to the backend.
5. Start sandbox. CRUCIBLE adds its PLC, FUXA, operations portal, conduits and zones,
   then starts the combined environment under the deployment policy.
6. CRUCIBLE automatically checks the application network and its verification
   endpoint. The user can repeat this with Verify infrastructure connection.
7. Open process dashboard for simulation controls and live readings. For the FUXA adapter this dashboard uses the sole uploaded FUXA; generic packages use their own application viewer. Open application still opens the application itself.
8. Stop, reset or remove the sandbox. The local uploaded application is retained.

The built-in Add FUXA demo action stages the prepared FUXA package in the same
single-application flow. There is no standalone reference-SCADA scenario.

## What the user supplies

```text
my-application/
  compose.yaml
  Dockerfile             if building from source
  application files
  crucible.json          optional for a single-service package
```

Compose can use an existing compatible image instead of a Dockerfile. The current
policy requires non-root, Linux-compatible applications, read-only root storage
and offline builds. Dependencies must be available in an image or packaged for
offline installation. General Node/Python packaging recipes remain available.

The Compose manifest is the only required intake manifest. `topology.yaml` and
`scenario.yaml` (also `.yml`) are optional extra project information. Packages can
be saved and staged with neither file, either one, or both. The review screen labels
them optional when included. Supplied files are retained but do not replace the fixed
infrastructure or override its network policy. Package type is descriptive metadata
and does not select a different infrastructure.

For multi-service applications, identify the service being tested:

```json
{
  "applicationService": "application",
  "applicationPort": 8080,
  "verificationPath": "/crucible/infrastructure"
}
```

For a single service, or a service named `application`, identification is automatic.
The port defaults to its first declared HTTP container port. Use simple port
numbers such as `ports: [8080]`; CRUCIBLE assigns the host-side loopback port.
A background application with no HTTP port can still receive a network-path check.

For an uploaded FUXA instance, set `verificationAdapter: "fuxa"` in crucible.json.
This checks its native tag API and advancing scan counter; it does not require a
custom verification endpoint in FUXA. The application must already have a project
configured for the fixed Modbus conduit and the pressure/flow/scan tags. The
`samples/uploaded-fuxa` package provides that supported deployment using the
maintained FUXA image. There is one FUXA instance: the uploaded target, with its own data volume.
The fixture configures FUXA devices/tags; it does not define a graphical HMI view.
Use Open process dashboard for pressure/pump inputs and current readings. With the FUXA adapter it reads and writes through the uploaded FUXA via the operations conduit. Connection checks
read FUXA's actual tag API, even when its landing canvas is empty.

## How the application connects

CRUCIBLE places the selected application in the control zone. Supporting services
remain on the uploaded package's private networks. It injects:

| Environment variable | Value | Purpose |
| --- | --- | --- |
| CRUCIBLE_ENVIRONMENT | oil-gas-pipeline | Identifies the fixed environment |
| CRUCIBLE_MODBUS_HOST | modbus-conduit | Controlled route to the PLC |
| CRUCIBLE_MODBUS_PORT | 502 | Modbus/TCP port |
| CRUCIBLE_SCADA_URL | Selected uploaded FUXA URL | Set for the FUXA adapter; empty for generic packages |

The application must use these settings or an equivalent supported adapter. Giving
an application an address does not modify its source code to understand Modbus.
An arbitrary Windows installer or proprietary program is not made compatible just
by uploading it.

The sample `samples/pipeline-monitor` is an actual small application using these
settings. Upload that folder directly. It reads PLC registers on each
request, displays them, and returns HTTP 503 if its controller connection
fails. It contains no PLC, SCADA or network topology definitions of its own.

## What verification means

The backend starts a short-lived maintained probe sharing only the running application's
network namespace. If the application is stopped, verification returns an explicit application-not-running error rather than checking another SCADA. It has its own process namespace, no host mounts, no Docker
socket, no Linux capabilities, a read-only filesystem and resource limits.

The probe independently reads real Modbus registers and the uploaded FUXA values. It checks that SCADA's scan
counter advances, preventing cached values from being mistaken for live data.
It then requests the application's configured verification path, if available.

An application can return:

```json
{
  "connected": true,
  "modbus": {"pressureKpa": 5000, "flowM3h": 600},
  "scada": {"pressureKpa": 5000}
}
```

| Result | Meaning |
| --- | --- |
| Application communication verified | Network reads succeeded and the application reported matching process values |
| Network path verified; integration unconfirmed | The infrastructure is reachable, but the application's verification endpoint is missing or did not confirm matching readings |
| Infrastructure connection failed | A required protocol/API connection failed or SCADA data was stale |

This is functional verification for a cooperating application, not attestation of
untrusted code. The acceptance test strengthens the demonstration by changing real
process pressure and disconnecting PLC/SCADA components, then checking the
application's actual responses. An application returning canned values does not
pass those tests.

The public check is `POST /api/sandboxes/:id/verify`. Results are saved in metadata
and `<sandboxRoot>-runtime/<id>/evidence/connection-<timestamp>.json`.
Verification is repeated after reset. A successful historical check is not a
promise that connectivity remains healthy forever; the interface shows a last
check and can rerun it.

## Implementation and compatibility

Routes and controllers call the sandbox service. `fixed-environment.service.mjs`
combines the sanitized application definition with the maintained baseline.
Uploaded services, networks and volumes receive distinct names. Uploaded names
cannot replace FUXA, the PLC, the field network or managed ingress.

Only the selected application receives a control-zone interface. It has no direct
field, operations or ingress-network interface. It reaches the PLC through the
permitted Modbus conduit, not a direct field-network connection.

New public uploads always use `fixed-industrial` mode; request bodies cannot select
a standalone deployment. The built-in demo stages an ordinary FUXA package in the same fixed-industrial mode. Older standalone built-in records are blocked from restarting and should be restaged.
Existing staged runtimes preserve their original behavior. Staging identical
content from an older standalone record creates a distinct fixed-pipeline record
with a clear suffix when necessary, rather than silently changing the old runtime.

## Running the acceptance test

```powershell
npm test
npm run test:upload
```

The upload test uses a separate backend, temporary library and hidden native
Electron windows. It uploads the sample through the real folder intake and HTTP
staging flow. It verifies live data, pressure-change propagation, connection
failure detection, recovery, control-zone placement, blocked host/direct-field
access, reset and deletion. It stores its record and screenshots under
`docs/upload-evidence`. It does not modify the user's saved packages or existing
sandbox runtimes.

## Manual process demonstration

See [fyp1-demonstration.md](fyp1-demonstration.md) for pressure/pump controls, process effects, failure recovery, reset and evidence. The operations service stays in its own zone; it uses FUXA native tag writes through the fixed HTTP conduit and confirms commands with fresh controller readback. Cached readings become visibly stale and disable controls. No reference FUXA is deployed. Generic applications do not receive a hidden SCADA or the FUXA-specific dashboard.
