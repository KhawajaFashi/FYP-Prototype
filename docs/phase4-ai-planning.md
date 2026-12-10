# Phase 4: evidence-grounded AI planning

Phase 4 produces a proposal for human review. It cannot execute an attack, change a pump, stop a service, or run a shell command.

## Demonstration in Electron — workflow update, 8 December 2026

1. Open the running sandbox, select **Analysis**, then **Plan security tests**. This navigates to the inline **AI planning** workspace; no additional dialog opens. The sidebar entry opens the same workspace.
2. In **Setup**, choose **Refresh Analysis and plan** for a complete run, or **Use current Analysis — skip refresh** to reuse valid evidence without new scans or Joern analysis.
3. Select an objective and permitted targets. **Advanced settings** contains the assumed origin and optional impact proposals. All six maintained FUXA scenario assets fit the three default objectives with impact proposals off.
4. Select **Generate AI plan**. Refresh mode performs discovery, source analysis, security matching and local AI generation in order, displaying the current stage. A failed stage stops later work. The original selected scope is checked against the refreshed assets and never silently expanded.
5. The completed proposal opens in **Plan**. Select one step to view its Overview, Prerequisites or References. **Evidence** contains model details, provenance, validation and limits; **Export plan JSON** stays in the header. Setup and target selections persist when navigating. During a new run or a failed refresh, an earlier result is explicitly labelled as the previous saved plan.

Reuse mode reads and validates saved Analysis, then requests planning; it does not refresh discovery, Joern or security knowledge. It cannot bypass stale, incomplete, changed-source or out-of-scope evidence. Analysis must be valid when planning starts. Source, deployment, discovery-run and catalog changes during inference still reject the result. If only the five-minute clock expires while the model is working, the unchanged source/deployment are rechecked and the result is explicitly labelled a snapshot-based proposal. It remains historical network evidence and must be refreshed before current decisions or future execution. No workflow executes attacks.

The screenshot's 22,158-byte error was caused by the broad six-asset attack-surface selection exceeding the measured 17,400-byte input budget before inference. The earlier successful test had used three control-authorization targets. The revised reducer selects the HTTP-read region for attack-surface review, discloses omitted code regions, shares identical software records and candidate origin, and omits duplicated supporting link examples/display metadata. Versions, software provenance, scope, origin-specific reachability, unknown conditions, exclusions and the publisher conflict remain. These are explicit reductions, not a larger model window or a claim of exhaustive six-asset coverage.

Full evidence remains in the saved Analysis and knowledge records. The model resolves software refs through softwareDefinitions and shared candidate origins through candidateDefaults; the validator restores authoritative origin references before checking scope. Larger or different scenarios can still be refused if required uncertainty does not fit.

Run `npm run test:phase4 -- --sandbox <UUID>` for the integrated native workflow acceptance test. See [workflow evidence](planning-workflow-evidence/live/workflow.json).

An origin is an assumed test position. It does not mean FUXA has been compromised.

## What the model receives

The backend selects a bounded region from saved evidence, not the entire source tree, packet capture or graph. It sends the objective and permitted scope; asset identities and versions; origin-specific direct reachability; sampled active Nmap and passive Zeek facts; reviewed security applicability, exclusions and unresolved conditions; configuration declarations; and selected Joern source locations with file hashes and CPG node IDs.

Joern evidence includes its version, immutable image, runner hash, source identity, and a checksummed bounded set of actual CALL/AST/REF witnesses. One or more relationships and their endpoints are retrieved into the prompt. Omission counts are explicit. The graph-evidence SHA-256 binds the saved bounded parent evidence before prompt sampling; the complete reduced prompt has its own contextHash. The control-authorization objective focuses on the native FUXA pump-control region; other control regions stay in Analysis and is disclosed as omitted from this objective's prompt. Other objectives select different regions.

The ordered reviewed locations are not asserted to form a complete call chain. CALL is a static candidate target; AST is syntax ancestry; REF is a reference such as a registered callback. None proves effective permission, execution, a vulnerability, or an attacker pivot. Configuration and runtime correlations retain their qualifications. The model gets sanitized bounded snippets when the reserved input budget permits them.

The default prepared FUXA example can read holding registers and its pump-control implementation contains coil-writing code. A source write operation does not establish that an arbitrary actor can reach or authorize that operation. Successful ordinary Modbus traffic does not prove unauthorized write access. A configured route and an observed connection are also different evidence.

## Responsibilities and boundaries

Electron collects scope. Node verifies current Analysis evidence, builds allowed assessment candidates and reduces the context. An isolated Python/FastAPI adapter requests structured JSON from local Ollama. The model selects and orders candidate IDs and writes short rationales and expected evidence. Node validates the response, adds authoritative references and prerequisites, and stores an immutable proposal.

The validator rejects unknown/duplicate candidates, extra command/payload fields, foreign assets, unsupported direct paths, unauthorized impact proposals, invalid dependencies, request/provenance mismatches and explicit completed-attack claims. Source/catalog/discovery changes during inference reject the response before storage. Clock-only expiry can retain a clearly labelled snapshot-based proposal after source and deployment revalidation; it does not become current network evidence. Missing models, invalid JSON and insufficient context capacity produce errors with no fake fallback.

State-changing and disruption proposals require explicit opt-in and remain **blocked pending prerequisites**. Every saved step is **not_executed**, with **executionApproved: false**. The planner container has no Docker socket, mounts, target tools or execution route. Node's existing fixed runtime reader may inspect source freshness; it does not import the app or run attacks.

The model window is 8,192 tokens, reserving 1,000 for output and 300 for safety. Input byte estimates are conservative estimates, not tokenization; actual provider counts are checked. The revised handoff caps estimated input at 5,800 tokens (17,400 UTF-8 bytes), following an actual-token rejection of the initial larger prompt. Detailed configuration hashes stay in saved Analysis, bound by the input fingerprint, when omitted from the prompt. Supporting examples may be reduced with omissions reported. Required uncertainty is retained; oversized scopes are rejected.

## What acceptance means

A successful real FUXA run establishes this maintained scenario's integration, reproducible provenance and proposal-only behavior. Deterministic negative tests exercise scope and evidence restrictions. It does not establish universal planning accuracy, vulnerability confirmation, effective authorization, exhaustive code analysis, or support for every uploaded application. Natural-language rationale still requires human review; structural validation cannot prove every model sentence true.

Phase 5/execution, action adapters, runtime approval and execution-result evidence remain separate. Comparative planner-quality studies and additional application profiles require further evaluation.

Current evidence and exact verification results are linked from [the Phase 4 checklist](phase4-checklist.md).

The local model has an eight-minute inference limit; the Node and Electron request deadlines allow additional response/validation time. A model timeout is reported explicitly, and an earlier saved proposal is never presented as the failed request's new result.


## Evaluation

Use `npm run evaluate:phase4` to audit retained real proposals without running the model. Explicit `--live --sandbox <UUID>` mode performs fresh multi-objective evaluations. Structural checks, phrase-review flags, inference failures and pending human judgement are reported separately. See [Phase 4 evaluation](phase4-evaluation.md).
