# Phase 4: evidence-grounded AI planning

Phase 4 produces a proposal for human review. It cannot execute an attack, change a pump, stop a service, or run a shell command.

## Demonstration in Electron

1. Open the running FUXA petroleum terminal sandbox and select **Analysis**.
2. Select **Run analysis** / **Refresh analysis**. This captures Nmap/Zeek facts, verifies the deployed source and builds security context in order.
3. Open **Graph** to inspect the Joern source graph or industrial network. These remain different graphs: a code relationship is not a network connection.
4. Select **AI planning**, then **AI attack planning**. Choose **Control authorization prerequisites**. Keep the origin as **uploaded-application** and select **uploaded-application**, **modbus-conduit**, and **plc** as targets.
5. Leave optional parameter-change/failure proposals off for the first demonstration. Select **Generate AI plan** and allow several minutes for local inference.
6. Review the proposed checks, prerequisites and evidence to collect. Export the JSON to show the exact context and model provenance. There is no Execute button or execution API.

An origin is an assumed test position. It does not mean FUXA has been compromised.

## What the model receives

The backend selects a bounded region from saved evidence, not the entire source tree, packet capture or graph. It sends the objective and permitted scope; asset identities and versions; origin-specific direct reachability; sampled active Nmap and passive Zeek facts; reviewed security applicability, exclusions and unresolved conditions; configuration declarations; and selected Joern source locations with file hashes and CPG node IDs.

Joern evidence includes its version, immutable image, runner hash, source identity, and a checksummed bounded set of actual CALL/AST/REF witnesses. One or more relationships and their endpoints are retrieved into the prompt. Omission counts are explicit. The graph-evidence SHA-256 binds the saved bounded parent evidence before prompt sampling; the complete reduced prompt has its own contextHash. The control-authorization objective focuses on the native FUXA pump-control region; the HTTP control region stays in Analysis and is disclosed as omitted from this objective's prompt. Other objectives select different regions.

The ordered reviewed locations are not asserted to form a complete call chain. CALL is a static candidate target; AST is syntax ancestry; REF is a reference such as a registered callback. None proves effective permission, execution, a vulnerability, or an attacker pivot. Configuration and runtime correlations retain their qualifications. The model gets sanitized bounded snippets when the reserved input budget permits them.

The default prepared FUXA example can read holding registers and its pump-control implementation contains coil-writing code. A source write operation does not establish that an arbitrary actor can reach or authorize that operation. Successful ordinary Modbus traffic does not prove unauthorized write access. A configured route and an observed connection are also different evidence.

## Responsibilities and boundaries

Electron collects scope. Node verifies current Analysis evidence, builds allowed assessment candidates and reduces the context. An isolated Python/FastAPI adapter requests structured JSON from local Ollama. The model selects and orders candidate IDs and writes short rationales and expected evidence. Node validates the response, adds authoritative references and prerequisites, and stores an immutable proposal.

The validator rejects unknown/duplicate candidates, extra command/payload fields, foreign assets, unsupported direct paths, unauthorized impact proposals, invalid dependencies, request/provenance mismatches and explicit completed-attack claims. Source/catalog/discovery changes or expiration during inference reject the response before storage. Missing models, invalid JSON and insufficient context capacity produce errors with no fake fallback.

State-changing and disruption proposals require explicit opt-in and remain **blocked pending prerequisites**. Every saved step is **not_executed**, with **executionApproved: false**. The planner container has no Docker socket, mounts, target tools or execution route. Node's existing fixed runtime reader may inspect source freshness; it does not import the app or run attacks.

The model window is 8,192 tokens, reserving 1,000 for output and 300 for safety. Input byte estimates are conservative estimates, not tokenization; actual provider counts are checked. The revised handoff caps estimated input at 5,800 tokens (17,400 UTF-8 bytes), following an actual-token rejection of the initial larger prompt. Detailed configuration hashes stay in saved Analysis, bound by the input fingerprint, when omitted from the prompt. Supporting examples may be reduced with omissions reported. Required uncertainty is retained; oversized scopes are rejected.

## What acceptance means

A successful real FUXA run establishes this maintained scenario's integration, reproducible provenance and proposal-only behavior. Deterministic negative tests exercise scope and evidence restrictions. It does not establish universal planning accuracy, vulnerability confirmation, effective authorization, exhaustive code analysis, or support for every uploaded application. Natural-language rationale still requires human review; structural validation cannot prove every model sentence true.

Phase 5/execution, action adapters, runtime approval and execution-result evidence remain separate. Comparative planner-quality studies and additional application profiles require further evaluation.

Current evidence and exact verification results are linked from [the Phase 4 checklist](phase4-checklist.md).
