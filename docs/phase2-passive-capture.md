# Phase 2: on-demand Nmap + Zeek

Discovery now has three ordered stages: **normal-traffic capture → offline Zeek
analysis → active Nmap and HTTP/Modbus checks**. The existing per-environment
lifecycle queue prevents two discovery runs for the same environment overlapping.
Normal application polling and ordinary health checks remain baseline traffic.

Docker supplies ownership, actual IP/network membership and container resource
samples through `inspect`, `network inspect` and `stats`. Nmap supplies bounded
TCP connect discovery. Zeek's built-in connection and Modbus analyzers replace
our prior `/proc/net/tcp` socket collector. CRUCIBLE only maps tool output to owned
assets and configured zones, preserves provenance and presents the results.
No new protocol decoder or CPU counter is implemented.

Up to three representative source namespaces are captured sequentially, each for
at most 10 seconds or 2,000 packets, with a 256-byte snap length. The capture helper
uses tcpdump with promiscuous mode disabled, only NET_RAW capability, no host
mounts/socket, a read-only filesystem, 96 MiB memory and 0.25 CPU limit. It is a
separate trusted root helper, not a privilege granted to uploaded software.
This captures traffic visible in those namespaces, not an entire physical network.

Zeek 9.0.2 is pinned to an official image digest. It processes saved captures as
user 1000, with network disabled, no capabilities, no host mounts, read-only root,
bounded temporary storage, 512 MiB memory and one CPU limit. All capture helpers
finish before Nmap starts. Failed capture/analysis produces partial evidence.
Unknown/external/ambiguous addresses are excluded from normalized observations.
Failed connection attempts do not become successful communication links.

PCAP files are saved under that run's discovery directory outside disposable
containers. They may contain application payload fragments: handle them as
sensitive test evidence. JSON exports include selected connection/Modbus fields,
timestamps and resource evidence, not raw packet payloads. Snap length and packet
limits can truncate traffic; silence or an absent log is not proof of isolation.
No full packet or Zeek log export UI is added in this milestone.

Docker stats samples cover capture and Nmap helpers. Short Zeek analyses can finish
between samples, so standard Python `resource.getrusage(RUSAGE_CHILDREN)` records
Zeek child CPU seconds and peak RSS on Linux. Its average CPU percentage is CPU
seconds divided by analysis wall seconds, relative to one core. Process peak RSS
is not the same as Docker container memory. Sample maxima are not guaranteed peaks,
and these figures do not represent total host/Desktop/VM consumption. Sampling
itself adds overhead. Baseline application-container samples are saved separately.

Use `npm run discovery:build` to prepare Nmap, capture and pinned Zeek images.
Then select **Discovery → Discover assets**. Saved results expose passive capture
end timestamps separately from active scan start time. Older reports remain readable.

Nmap service-version probing, OS detection and NSE are not enabled indiscriminately
against OT components. Zeek provides supported observed protocol analysis;
installed Docker/package metadata remains useful for silent software and versions
that cannot be reliably fingerprinted from traffic. This is fixed-lab discovery,
not universal identification of arbitrary software, encrypted traffic or firmware.

Official references: [Zeek installation](https://docs.zeek.org/en/current/install.html),
[offline JSON logging](https://docs.zeek.org/en/current/quickstart.html),
[built-in Modbus logs](https://docs.zeek.org/en/current/scripts/base/protocols/modbus/main.zeek.html).

Current execution results and resources are recorded in
`docs/phase2-evidence/nmap/workflow.json` and `snapshot.json`. The earlier
`validation.json` describes the Nmap-only revision until superseded by a new record.
