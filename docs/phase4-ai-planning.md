# Code aware handoff update

The Phase 3 extension supplies bounded source paths/configuration and richer
Nmap/Zeek/catalog evidence. Current implementation and demonstration instructions
are in [phase3-code-context.md](phase3-code-context.md). Source-aware reports block
planning when source matching or freshness is unavailable. Old runtime-only
artifacts remain historical; rebuild knowledge before the current demonstration.
The handoff uses deterministic relevance, shared repeated facts, measured bytes,
a token estimate and reported actual Ollama tokens. Detailed graphs stay outside
the prompt; retrieval accepts recorded node IDs only. No executor or model tools
were added. See the revision-specific native evidence for actual validation.

# Phase 4: local AI attack planning

Phase 4 creates bounded assessment proposals for the fixed FYP-1 lab. It does not
execute them. The real local Ollama model selects/orders grounded candidates and
writes concise reasons and expected evidence. There is no rule-based substitute
pretending to be AI when the model is unavailable.

## Use in Electron

1. Start Ollama with the installed local model. This setup uses `gemma4:12b`.
2. Start CRUCIBLE normally. Docker Compose starts Node and its FastAPI planner dependency.
3. Start the uploaded FUXA sandbox; run **Discover assets**, then **Build security context**.
4. Open **AI attack planning** in sandbox details.
5. Choose an objective, an explicitly assumed test origin and permitted targets.
6. Optionally include parameter-change or failure-test proposals. They stay blocked
   pending prerequisites and separate execution authorization.
7. Choose **Generate AI plan**, review the steps and references, then **Export plan JSON**.

No plan action runs when Generate or Export is clicked. Model inference can take
several minutes on this laptop. The current 12B model uses mixed local GPU/CPU
resources; it is not a low-latency service. A rejected or timed-out response produces
an explicit error, preserving any previously accepted plan.

An assumed origin means a test network position for this planning request. It does
not assert that an attacker has compromised the application or acquired credentials.
Recorded reachability is not proof of actor authorization or a viable attacker pivot.

## Data flow

Electron -> Node planning controller/service -> Python/FastAPI -> local Ollama.
The response returns to Node for deterministic validation and immutable storage.

The model receives a bounded context containing:

- Assets, configured roles/zones, known software identities and endpoints.
- Recorded topology links with their evidence status.
- Direct, successful Phase 2 endpoint observations from the selected origin.
- Relevant Phase 3 records, missing conditions and source reference IDs.
- The excluded advisory IDs, which cannot be used as attack premises.
- The selected objective, scope, proposal permissions and allowed assessment candidates.

Candidate construction is deterministic. The model makes the selection, sequence,
dependencies and explanatory text. This constrains generation to supported actions
without claiming that deterministic candidates themselves are AI reasoning.
Multiple interface addresses of one service do not create duplicate logical service
checks or establish redundant applications. Configuration-only links never create
active-check reachability. No transitive attacker path is inferred from the graph.

Actions currently supported are evidence review, bounded read-access assessment,
communication-dependency review, and optionally controlled parameter/fault-test
proposals. There is no exploit-payload generator, shell command field, model tool
interface or attack-execution endpoint. This is a scoped planning prototype, not
an autonomous agent or a universal exploit planner.

## Validation and phase boundaries

The server validates strict output keys, bounded step/text counts, candidate IDs,
origin/target scope, direct reachability, proposal permissions, affected components,
earlier-step dependencies, response/request binding and provider provenance.
Unknown, duplicated, out-of-scope or unsupported proposals are rejected before saving.
Model tool-call responses and incomplete/truncated JSON are rejected.

The server supplies the final asset/endpoint/knowledge/source references from its
own candidates, instead of trusting model-invented references. State-changing and
disruptive proposals always carry `blocked_pending_prerequisites`. All steps are
`not_executed`; validation means `accepted_for_review`, with `executionApproved: false`.

The generation layer has no Docker socket, target network tooling or container
mounts. Its only model connection is an administrator-configured local Ollama
endpoint. It does not send application data to a cloud model. The shared Node
backend still performs its existing read-only runtime inspection to qualify source
freshness; planning does not invoke discovery, verification or lifecycle actions.

Natural-language reasons still need human review. Structural validation cannot prove
that every model sentence is true. In particular, expected evidence must allow access
controls to be present or absent, rather than assuming a credential mechanism exists.
Untrusted names and source text are treated as input data, not instructions.

Phase 2 facts and Phase 3 files remain unchanged by generation. Each saved plan records
discovery/knowledge run IDs, catalog hash, context hash, model digest, prompt version,
response hash and timing. Plans become historical when their source context changes
or becomes stale. A source change during inference causes rejection before saving.

## Deployment and configuration

The planner has its own `planner/Dockerfile` and pinned Python requirements. It runs
as UID 1000 with a read-only root, no capabilities, no new privileges and no Docker
socket. Its host port is bound to `127.0.0.1:8001`. Node uses `http://planner:8001` in
Compose. The planner health check does not require the model to be running, so other
CRUCIBLE features remain available when Ollama is unavailable.

Compose defaults:

| Setting | Default | Purpose |
| --- | --- | --- |
| CRUCIBLE_PLANNER_MODEL | gemma4:12b | Installed local model name |
| CRUCIBLE_OLLAMA_URL | http://host.docker.internal:11434 | Host-local Ollama from Docker |
| CRUCIBLE_PLANNER_URL | http://planner:8001 | FastAPI URL used by the containerized Node backend |

For native backend development, the Node default is `http://127.0.0.1:8001`, while
FastAPI defaults to local Ollama at `http://127.0.0.1:11434`. Configure host settings
before launch; model URLs and models cannot be overridden by a planning request.
No API key is needed for the selected local provider. Cloud URLs/models are not
supported by this implementation.

The Ollama server remains separate from the sandbox networks. It is not an asset
under test and is never a generated plan target. On this Windows installation,
Docker can reach its loopback-bound listener through `host.docker.internal` without
exposing the listener to the LAN. Other host platforms may need a deliberate local
connectivity setup; do not assume that networking arrangement is universal.

## API and persistence

- `GET /api/planner/status`: configured local model availability.
- `POST /api/sandboxes/:id/plans`: objective, originAssetId, targetAssetIds,
  allowStateChangeProposals and allowDisruptionProposals.
- `GET /api/sandboxes/:id/plans/latest`: saved proposal with freshness qualification.
- `GET /api/sandboxes/:id/plans/history`: saved run summaries.

FastAPI exposes `/health`, `/v1/status` and `/v1/plan`. No execution route exists.
Plans use the existing immutable evidence store in
`<sandboxRoot>-runtime/<sandboxId>/planning`, separate from discovery and knowledge.

## Tests

- `npm test`: JavaScript validation, service/storage/API and renderer regression suite.
- `npm run test:planner`: Python/FastAPI adapter tests in the planner container.
- `npm run test:planning`: real Ollama generation through Electron, export, grounding,
  persistence, source preservation and unchanged process/service checks.

The live audit uses the running prepared FUXA environment and explicitly refreshes
Phase 2/3 as setup. Model output is not replayed from a fixture in that audit.
Deterministic unit tests separately cover invalid references, forbidden permissions,
missing models, incomplete responses, injection-like data and provider outages.

See [the Phase 4 checklist](phase4-checklist.md). The model API uses
[Ollama structured output](https://docs.ollama.com/capabilities/structured-outputs)
and the service follows [FastAPI request models](https://fastapi.tiangolo.com/tutorial/body/).
