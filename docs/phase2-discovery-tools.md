# Phase 2 discovery engine and workspace update

5 December 2026. Phase 2 remains **asset and topology context**. This update does
not add security knowledge, vulnerability matching, attack planning or execution.

## Why Nmap, rather than Dragos?

[Dragos's offering terms](https://dragos.brightspotcdn.com/19/e2/7c213b9d4b03aa3f70324e24cda7/dragos-offering-descriptions-09-25.pdf)
describe a commercial subscription licence for its platform. We do not have that
licence or a Dragos installation, so CRUCIBLE does not claim a Dragos integration.

We selected **Nmap 7.99**, a maintained, widely used network-discovery tool. Its
[official TCP connect documentation](https://nmap.org/book/man-port-scanning-techniques.html)
describes unprivileged `-sT` scanning. Nmap replaces our home-grown TCP reachability
routine. CRUCIBLE remains the orchestrator and evidence normalizer; it supplies
owned runtime inventory, network-zone assignments, narrow protocol confirmation,
selected installed-package identity and the topology interface.

Nmap is free for the intended local academic use and publishes its source under
the [Nmap Public Source License](https://nmap.org/npsl/). This is not a permissive
BSD/MIT licence: the publisher identifies restrictions on embedding/redistributing
Nmap in proprietary products. We invoke a separately installed containerized tool;
this work is not a commercial redistribution/OEM-licence assessment. Preserve the
upstream licence and assess distribution terms before packaging a public product.

## What actually runs

1. The backend verifies ownership of the selected deployment and its networks.
2. Docker inventory supplies containers, actual addresses and network membership.
   This is white-box lab inventory, not blind discovery of an unknown company.
3. A short-lived discovery container shares one owned origin's network namespace.
   It uses a non-root account, read-only filesystem, dropped capabilities, no host
   mounts and no Docker socket. It has its own process namespace and limited resources.
4. Nmap runs **TCP connect only**, with explicit private IPs and candidate ports.
   DNS lookup and host discovery are disabled; retries, rate and time are bounded.
   There is no subnet sweep, raw-packet SYN scan, OS detection, NSE script or `-sV`.
5. CRUCIBLE confirms open candidate endpoints with bounded HTTP GETs and Modbus
   function-3 register reads. These are our protocol adapters, not Nmap fingerprints.
6. Selected package manifests/interpreter metadata provide installed version evidence;
   HTTP headers retain separate, reported provenance. Missing versions remain unknown.
7. The backend saves the normalized report, including Nmap version, scan method
   and per-origin provenance. The renderer shows the engine and exports the same JSON.

The configured IP/port pairs are preserved: ports for one target are not expanded
onto other targets. At most two Nmap processes run per origin; each target has an
eight-second host timeout. Nmap XML is bounded and accepts only the requested host,
ports and known states. Missing/incomplete results become unknown/partial, not
invented closed ports. Filtered/unreachable observations are not proof of a policy.
No custom TCP fallback silently substitutes for a missing/failed Nmap installation.

The [official service-detection documentation](https://nmap.org/book/man-version-detection.html)
explains that `-sV` sends additional protocol probes. It is deliberately not enabled
in this initial OT-lab profile. A port number or Nmap service-name lookup alone is
not sufficient evidence that a device is a PLC, FUXA or a specific software version.

## Build and use

Run `npm run discovery:build` once on this computer. The dedicated image is
`crucible-discovery:nmap-7.99-v1`, built from a digest-pinned Node base and
Alpine's exact `nmap=7.99-r0` package. It is separate from deployed application images.
Then open CRUCIBLE, start the desired environment and choose **Discovery → Discover
assets** in its workspace. Old snapshots retain their original provenance; rerun
discovery to obtain Nmap-backed results.

`npm run test:phase2` verifies the current petroleum scenario and native workspace.
`npm run test:phase2:accuracy` runs independently authored HTTP/TCP fixtures.
The earlier pipeline workflow remains available as `test:phase2:legacy`.

## Interface

Opening an application now shows a larger workspace with keyboard-accessible tabs:

- **Overview:** lifecycle controls, application links and infrastructure verification.
- **Services:** individual component health.
- **Discovery:** asset/topology discovery and saved results.
- **Security knowledge / AI planning:** separate entry points for later-phase work.
- **Maintenance:** logs, reset, package files and removal.

Background status refresh preserves the selected tab. Arrow keys move between
tabs; the active panel and tab have accessible labels. Destructive controls are
kept in Maintenance. The operations description correctly identifies the process
dashboard as read-only; process controls are in uploaded FUXA.

## Evidence and limitations

Revision-specific evidence is under `docs/phase2-evidence/nmap/`. The petroleum
oracle is independently authored in `scripts/fixtures/petroleum-tank-truth.json`.
Fixture tests check explicit/hidden versions, misleading FUXA titles, opaque TCP
services and a stopped service. Native tests check the current tank inventory,
protocols, prohibited paths, unchanged process inputs, provenance, export and UI.

An established tool does not guarantee universal discovery accuracy. Our results
cover this fixed software environment and bounded endpoint candidates, not all
ports, UDP, IPv6, physical device manufacturers/firmware or arbitrary industrial
products. Network zones still come from maintained configuration; installed
metadata is not a remote authenticated fingerprint. No Dragos-equivalent passive
OT monitoring, deep protocol inventory or continuous discovery is claimed.
