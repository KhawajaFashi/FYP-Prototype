# Current Phase 3 code graph — Joern

7 December 2026. Joern 4.0.702 replaces the custom Acorn graph generator.
Earlier design/acceptance notes below are preserved as history. The current
implementation, setup, evidence boundaries and measurements are described here.

## What generates the graph

The official image is pinned to:
`ghcr.io/joernio/joern@sha256:1d16959d367d06e43e804d9b55e436e0acaf6633123b813743b9b665b40d522c`.
The packaged `io.joern.joern-cli-4.0.702.jar` identifies its release. Joern's
`joern-parse --language JAVASCRIPT` generates a CPG and applies its default
layers. `joern-export --repr all --format graphson` exports the graph.

A fixed Python job reduces the interchange format without resolving calls.
The backend adapter projects Joern methods, call sites and source locations;
CALL targets come exclusively from Joern CALL edges. AST ancestry and method
references retain their own edge types and raw CPG witnesses. They are never
relabeled as runtime calls. Source-specific display labels identify routes,
socket registrations, communication operations and security-related calls.
These labels are CRUCIBLE annotations, not a second call-resolution engine.

The four focused views are reviewed selections of Joern locations. Their
ordered display is not proof of a complete execution chain. External methods
and dynamic device selection can remain unresolved, even where the source
contains a relevant definition. Full control/data-flow and taint findings are
not claimed by this UI projection. The original CPG retains Joern's wider
representations for inspection; no AI inference runs during graph generation.

## Runtime evidence and freshness

The existing selected-source manifest, exact live file checks, stored settings
qualifications, package/project/database hashes, and saved Phase 2 discovery
remain in use. Every code location carries its source revision, file hash,
line/column and original CPG node ID. Runtime link evidence remains explicitly
separate: configured endpoint, active Nmap/protocol checks and passive Zeek
observations. A source call site or a normal network exchange does not prove
unauthorized permission, vulnerability or attacker access.

The graph cache key binds source identity, pinned image, analysis version and
fixed runner hash. Cached graph and CPG bytes are SHA-256 verified before reuse.
A changed source revision cannot reuse the old graph. Runtime/configuration or
discovery changes refresh the analysis report while reusing an unchanged source
graph. Engine/runner identity changes invalidate saved analysis too. There is
no custom graph fallback when Joern is unavailable. Existing old reports remain
historical and require a rebuild to obtain a Joern report.

## Execution, resources and storage

Joern runs as an on-demand disposable Docker job with no network, user 1000:1000,
all capabilities dropped, no-new-privileges, no host bind mounts, two CPU cores,
4 GiB container memory and a 256-process limit. Its JVM heap is bounded to
1.5 GiB. The job does not import application modules, install dependencies or
start FUXA. The job filesystem is disposable and writable for Joern output;
it is not described as a read-only filesystem. Fixed source files are copied
through the Docker CLI rather than mounting arbitrary host paths.

The job timeout is 240 seconds. Its labelled container is checked and removed
on success or failure; unrelated containers are not removed. The large GraphSON
interchange is discarded after tool-fact extraction. Only the projected graph,
full binary CPG, hashes and measurement metadata are cached locally under the
sandbox analysis directory (`joern-<cache key>`). The full CPG can contain source
information and stays local; it is not sent to the AI or exposed by code-snippet
retrieval. Different source revisions create separate retained cache entries.

CPU is measured through cgroup `cpu.stat`; peak container memory comes from
cgroup v2 `memory.peak`, including interchange reduction. The report also records
largest-child RSS, which is a different metric. CPU core-seconds divided by job
wall time gives average use of one core; it can exceed 100% with the two-core
cap. These job measurements exclude the host Docker VM and other services.
The service/native workflow records extra orchestration time separately.
When cached, Joern is not started and has no persistent idle process. The pinned
image occupies about 6.13 GB according to local Docker image accounting;
that disk footprint is separate from runtime memory use.

## Executed measurements and acceptance

All five installed phase-only acceptance checks passed on the existing uploaded
FUXA. The first cold request took 34.54 seconds, with
27.86 seconds inside the analysis job,
50.17 CPU core-seconds and
1221.8 MiB cgroup peak memory. Average job CPU
was 180.1% of one core, under its two-core cap.
A separately timed cold service run took 48.43 seconds with 1224.8 MiB peak;
results vary with host load and filesystem/JVM warming. Direct cached graph
loading took 0.047 seconds without Docker calls. The final native cached request
took 4.87 seconds including live runtime verification.

Regression suite: 178 backend/scripts and 38 frontend tests passed. Graph source
identity, engine changes, missing-tool failure, labelled cleanup, source mismatch,
unknown prerequisites and UI/export behavior are covered. No model was called.
See [installed workflow](phase3-joern-evidence/workflow.json),
[first cold run](phase3-joern-evidence/initial-installed/workflow.json) and
[engine/cache measurements](phase3-joern-evidence/engine-workflow.json).

## Setup and demonstration

1. Install the pinned tool with `npm run joern:pull` if it is not already present.
2. Run CRUCIBLE's normal backend/desktop workflow and start the prepared FUXA
   environment. No Joern service is added to always-running Docker Compose.
3. Open the sandbox's **Analysis** workspace and click **Run analysis** (or
   **Refresh analysis** for an existing snapshot). Discovery, source analysis and
   security matching run in sequence, with progress shown in the same workspace.
4. Start with Summary. Open Assets for the inventory and Security for filtered
   results and a single selected detail panel. Evidence contains provenance,
   individual conditions, connection checks, tools, resource use and limitations.
5. Open **Graph** on demand. Application code shows a bounded selection of actual
   Joern relationships, with search, node selection, zoom and code retrieval.
   Industrial network shows the saved topology. Unresolved calls remain explicit;
   no visual edges are invented between disconnected code locations.
6. Use Export for the saved security context or discovery JSON. AI planning
   remains a separate workspace and is not invoked by Run analysis.

Repeat installed phase-only acceptance with:
`npm run test:phase3 -- --sandbox <running FUXA sandbox UUID>`.
This performs discovery, source analysis, knowledge matching, native inspection,
cache reuse and export without running a model, attacks, pump controls or resets.
The separately invoked older real-model integration script remains a different
acceptance activity; its historical results are not claimed as new Joern/model
validation.

## Scope and official references

The current source profile is twelve approved FUXA server files (eleven JS plus
package metadata). Matching-source/runtime verification remains specific to the
reviewed FUXA images. Adding Joern does not automatically provide source for
arbitrary uploaded images or establish support for every frontend/language.
Dependencies, the Angular client, effective account permissions, runtime traces
and universal vulnerability detection are outside this acceptance.

- [Joern source and Apache-2.0 licence](https://github.com/joernio/joern)
- [JavaScript frontend](https://docs.joern.io/frontends/javascript/)
- [Graph export](https://docs.joern.io/export/)
- [Unresolved/external calls](https://joern.io/blog/interproc-dataflow-2024/)
- [CPG schema](https://cpg.joern.io/)

---

## Historical custom graph design — superseded

# Code aware security context for FYP 1

## What changed

The earlier Phase 3 acceptance covered runtime facts and the reviewed catalog.
The new milestone adds application source, bounded static relationships, stored
configuration, runtime correlation and an objective-specific planner handoff.
These are additional acceptance requirements; the historical catalog results
alone do not establish this milestone.

The pitch brief calls for structured industrial context rather than an
unstructured prompt. The original local proposal and supervisor-response
documents were reviewed alongside the current phase checklists. They are
reference material. The precise code-aware FUXA scope below follows the user's
current clarified requirements, rather than claiming that the old documents
mandated every implementation detail.

## Gap assessment and implementation sequence

Previously complete: uploaded application lifecycle, fixed tank infrastructure,
Nmap/Docker/Zeek discovery, provenance, reviewed knowledge, conservative version
matching and proposal-only planning. Missing: actual source identity, application
graph, source/runtime checks, focused retrieval and measured code-aware handoff.
The planner also omitted much discovery/source detail and did not recognize
passive-Zeek-only link evidence in its failure-proposal rule.

Implementation sequence: establish matching source; extract and persist a bounded
graph; correlate files/configuration with the selected deployment; enrich existing
assessments; reduce objective-relevant context; integrate native inspection and
exports; test the read/control examples and complete native workflow. Existing
catalog matching, evidence and planner scope validation are retained.

## Supported application source

- FUXA server package **1.3.6-3032**; JavaScript, Express and Socket.IO.
- Profile `fuxa-server-industrial-v1`; selected image files retained under
  `backend/analysis/fuxa`, with the original MIT license and SHA-256 manifest.
- Source obtained using `docker cp` from a **never-started**, network-disabled
  container of the maintained derived image. No application source was executed
  during this import.
- Derived image ID:
  `sha256:eda1af7c7ea342917f5172b5c13dea071b9aba0a6db82c6e202c5d66e5adfd10`.
- Base image:
  `frangoteam/fuxa@sha256:d748811cdd7aa715ee6ed9149987f1e84260e47a4e78b7bf42e2472024c462eb`.
- An upstream Git commit is **not established**. The version and image/file
  snapshot identify the analyzed revision; we do not invent a matching commit.

The local FUXA checkout reports the same version but two selected files contain
different code after normalizing line endings. It was not silently substituted.
For an upload containing the supported server source, that uploaded source takes
precedence. Missing or different files are reported as limited/mismatched.
A Compose image reference is not treated as source code: a prebuilt supported
image is analyzed using the separately retained actual image-file snapshot.

The scope is twelve selected files including package metadata, with eleven
JavaScript files. Angular/TypeScript client code, generated output, dependencies,
credentials, arbitrary installers and universal code auditing are outside scope.
Acorn 8.15.0 and acorn-walk 8.3.4 parse JavaScript; we do not implement a language
parser, import analyzed modules or execute their settings files.

## Read and control examples

1. Industrial polling: Modbus `this._polling` calls `_readMemory`, which contains
   `client.readHoldingRegisters`. Other supported read calls are recorded too.
2. Native control: `DEVICE_VALUES` Socket.IO handling includes
   `isSocketWriteAuthorized`, then `devices.setDeviceValue`, dynamic device
   selection, Modbus `this.setValue`, `_writeMemory` and `client.writeCoil`. The prepared `fillDemand` and `drawDemand` tags use coil memory; level uses holding registers. Other write call sites remain in the graph but are not claimed as the pump route.
3. HTTP cached read: `GET /api/getTagValue` and the runtime tag-value accessor.
   This API returns cached readings; polling is the industrial read path.
4. HTTP control: `POST /api/setTagValue`, its permission checks and tag-write
   dispatch. This is separate from the native HMI's Socket.IO event path.

These outlines were checked against the actual selected image source. Exact
locations come from AST nodes. Dynamic device dispatch is inferred, not a proven
whole-program call chain. The graph records modules, functions, routes, events,
imports, communication points, input references and security-check locations.
Input-reference co-occurrence is **not complete taint analysis**. A check's
presence does not prove its dominance, effectiveness or resistance to bypass.

## Runtime and configuration correlation

Analysis uses the saved current Phase 2 snapshot. Only the owned, supported image
can be asked to run a fixed filesystem reader. That reader imports Node built-ins
only, uses fixed paths and bounds, rejects symlinks and returns selected hashes.
It never loads FUXA source modules, evaluates settings, sends network requests,
starts scanners or modifies the application.

The report compares all twelve selected file hashes with the deployed container,
not just the version string. Other images remain unsupported and are not asked
to run this reader. Stored settings are parsed for approved literal booleans;
saved overrides retain only those booleans. Prepared project intent retains the
owned Modbus endpoint, enabled state and tag IDs, not HMI scripts or credentials.
Source, package configuration, stored settings, prepared project, runtime files
and discovery revisions participate in freshness checks. The mutable project database and its journal/WAL are hashed without exposing their contents; edits invalidate the saved analysis, even though effective in-memory configuration is not established. Catalog changes retain
the existing knowledge freshness checks.

Configuration, static source, successful active checks and normal Zeek traffic
remain separate evidence. The prepared project is not proof of the mutable
project database or effective in-memory settings. The controller/process and
SCADA-conduit links remain infrastructure relationships, not source-code calls,
direct attacker reachability or pivots.

## Security enrichment and uncertainty

The 32-record reviewed catalog is retained. All existing advisory exclusions,
source conflicts, unknown actor access and permission conditions remain intact.
Each assessment adds its bounded code coverage, relevant path references, stored
configuration facts, individual prerequisite review and later validation needs.
Most advisories remain product-level context; this milestone does not claim
that every advisory's exact vulnerable function has been localized.

Node-RED configured false is a stored declaration. It is not automatically proof
that a feature is disabled in memory. A source write call proves a call site,
not runtime write support for every device, and never unauthorized permission.
Effective settings, account roles, chosen actor access and control enforcement
need separately authorized later validation. A source suspicion or applicability
match never becomes a confirmed vulnerability.

## Context and retrieval

The graph is stored as immutable `analysis` runs alongside existing discovery,
knowledge and plan collections. Detailed files/graph/packet evidence stay outside
the model prompt. The knowledge export includes the source manifest, path outlines,
correlations and selected sanitized excerpts; the graph API returns the detailed
versioned graph. Retrieval accepts **one to eight recorded node IDs**, not paths,
commands, queries or shell access. Comments and most literals are removed from
excerpts using Acorn tokens; excerpts remain untrusted data.

The handoff selects objective regions, groups repeated assessments, shares
repeated action descriptions/prerequisites and reports omissions. Control
authorization focuses on the uploaded application, Modbus conduit and controller;
other permitted assets can remain outside this particular reduced view. All
unknowns for included records/candidates remain explicit. Critical uncertainty is
not discarded to make a prompt fit; genuinely oversized scopes are rejected.

Budget: configured 8,192-token model window, 1,000 output tokens, 700 for system
and response-schema overhead, 300 safety tokens, and a 5,800-token input-estimate cap. This adds measured headroom after the Joern
handoff exceeded the actual-token reserve on 7 December; see the current
[Phase 4 checklist](phase4-checklist.md) for the retained rejection and successful-run evidence.
The estimate is UTF-8 JSON bytes divided by three, **not an exact Gemma tokenizer**.
Actual bytes are measured; the planner records Ollama's actual prompt/output token
counts and rejects a reported prompt that leaves insufficient response capacity.
Budget reduction is deterministic and introduces no extra model service.

The planner receives source identity, file hashes/locations, focused path steps,
configuration qualifications, Nmap/Zeek evidence and any retained examples, reviewed source metadata,
applicability explanations, source conflicts and unknown prerequisites. Full
source, secret values, raw packet payloads and arbitrary source instructions are
not supplied. No model tools, target commands or executor are available.

## Native demonstration

1. Add the current FUXA petroleum demo and start it. Existing older records are
   not silently converted. Show the native FUXA tank still works as before.
2. Run Discovery. Show normal Zeek observations separately from Nmap checks.
3. In Security knowledge, choose **Analyze application**. Show source revision,
   selected-file match, read and native-control path outlines.
4. Expand a path and choose **Inspect code reference**. Show file/line/hash-backed
   evidence and the explicit unresolved dispatch/authorization limits.
5. Choose **Build security context**. Show unchanged version exclusions and vendor
   conflict, plus code references and stored configuration qualifications.
6. Open AI planning, choose control authorization and the application/conduit/PLC
   targets. Generate a proposal. Show its byte/token measurements, source identity,
   unknowns, references and `not_executed` steps. Generate/Export executes nothing.
7. Export JSON. Use `docs/phase3-code-evidence` to compare runtime-only and enriched
   context for the recorded objective and inspect the actual request/provider data.

## Validation and extensions

Run `npm test`, `npm run test:phase3:code` and the planner's Python unit tests.
`npm run test:phase3:catalog` retains the previous catalog/workspace checks, permitting only the fixed source reader and saving new results separately.
The code-aware native audit creates its own deployment and dedicated planner,
uses real local Ollama, verifies unchanged process state and removes its resources.
Executed results belong in `phase3-code-evidence/workflow.json`; do not replace
them with expected counts or call a failed run acceptance.

FYP-2 extensions include broader source revisions/languages, client analysis,
interprocedural alias/taint analysis, dependency/SBOM coverage, more exact advisory
localization, effective configuration inspection and comparative planning studies.
This is not a certified audit, universal software analyzer or execution engine.

Upstream parser documentation: https://github.com/acornjs/acorn.
Application source: https://github.com/frangoteam/FUXA.
Exact retained-source identity and license are in `backend/analysis/fuxa/manifest.json`.

## Recorded installed result

The installed implementation passed 207 JavaScript checks, 12 Python checks and
seven native workflow checks on 6 December 2026. The actual source-aware proposal
used 6,761 prompt tokens and 353 output tokens, took 204.4 seconds, remained
unexecuted and exported reproducibly. The tank stayed at 50 percent / 3,000 m3,
with zero receipt/transfer flow and both pumps stopped. Actual prompt tokens
include system/chat overhead; the 6,174-token JSON estimate excludes that overhead.
The reduced runtime-only baseline was 16,545 bytes; enriched context was 18,522.
This is one objective on the maintained scenario, not general model accuracy.

The seven retained catalog/workspace compatibility checks also passed. Their new
results are under `phase3-code-evidence/catalog-compatibility`, preserving the
previous `knowledge-evidence/reviewed-prerequisites` acceptance artifacts.


## Existing uploaded FUXA compatibility

The original derived image identity remains the import provenance. On 6 December
2026 the existing image `sha256:ffd7659ae49ea2296b758074809a68322a0779ea1a76aa7b2c1865bbe4d3b4bf`
was reviewed separately using approved-file copies from a never-started,
network-none container. All twelve selected source hashes match this profile.
Its `/usr/local/bin/node` SHA-256 is
`94efd062ed066c1a0b332e18249859c905e920eeada5df55d24c99b919629a90`, identical to
the original reviewed image. The manifest records this additional immutable image;
version strings and mutable tags never grant reader trust. Live source hashes
are still checked on each analysis. This does not add support for arbitrary images.

The original warnings combined an unrecognized older image with a report linked
to a superseded discovery. A display race could also leave the old graph visible
after a build refreshed it in the backend. Build now refreshes both views and
ignores delayed initial reads. Warning text differentiates an expired scan from
an analysis requiring rebuilding or an image requiring review.

## Supervisor demonstration in simple words

1. Open Sandboxes, select FUXA petroleum terminal and run Discover assets.
   This collects a current picture of deployed services and communication.
2. Open Security knowledge and click Build security context promptly after
   discovery. This also refreshes missing/outdated source analysis automatically.
   For a separate demonstration of source parsing, click Analyze application
   first, then Build security context. A separate Analyze after Build creates
   newer evidence and requires another Build.
3. Show Matching source verified and 12 selected files match. We compared actual
   file hashes from the running application with the selected analyzed files;
   matching a version name alone would not be enough.
4. Expand Industrial read polling. Explain: FUXA repeatedly asks the controller
   for current measurements. The code path includes readHoldingRegisters.
5. Expand Native FUXA control request. Explain the outline as: user pump request,
   server handler, permission check, device selection, Modbus coil write.
   The dynamic choice of device is inferred. Click Inspect code reference to
   show the file, line and bounded sanitized excerpt behind a step. This locates
   relevant code; it does not prove a complete execution trace or bypass.
6. Expand Linked runtime evidence. Configuration states the intended endpoint;
   Nmap records bounded reachability checks; Zeek records normal communication
   that was observed. Code and runtime evidence support different claims.
   A normal read does not prove that an unauthorized person can write.
7. Open Evidence and prerequisites on a matched result, then Reviewed sources.
   Explain which facts match, what remains unknown, and which reviewed vendor,
   MITRE or protocol source supports the context. The two matches are context
   matches, not two confirmed vulnerabilities. The conflicting vendor advisory
   deliberately remains unknown.
8. Export context JSON. The saved knowledge includes the selected source identity,
   paths, source references, runtime facts and applicability reasoning. For the
   next phase the backend reduces these into an objective-specific AI context:
   selected assets/connections, versions, relevant code paths and excerpts,
   configuration qualifications, security sources, excluded advisories and
   missing prerequisites. The detailed entire graph/source is not sent.
   AI planning and attack execution remain separate from this Phase 3 demo.

If discovery is over five minutes old, run it again and rebuild. If a newer scan
already exists, only rebuilding is needed. A source/configuration change also
requires rebuilding; a genuinely unreviewed image needs source review rather
than repeated scans. Close/reopen the Security knowledge dialog after updating
the renderer (reload the desktop with Ctrl+R if it still has older JavaScript).
