# CRUCIBLE implementation review

Historical review from 7 October. The later Phase 1 implementation and current
acceptance evidence are documented in [phase1-implementation.md](phase1-implementation.md)
and [phase1-checklist.md](phase1-checklist.md); the remaining-work statements below
describe the earlier staging-only version.

Reviewed on 7 October 2026. Scope: the Electron desktop frontend, Node.js intake backend, current sandbox records and the bundled AWS sample application. Existing uploaded files and sandbox directories were retained.

## Assessment

Electron, Node.js orchestration and a later Python FastAPI planner are a reasonable split for this desktop prototype. Keep the renderer focused on user interaction, route privileged operations through narrow preload methods, and let the Node.js service own provisioning jobs. FastAPI can expose planning/attack-engine APIs without becoming a second owner of the sandbox lifecycle.

The immediate problem was the meaning of deployment. The old backend extracted ZIP files and wrote metadata with `status: staged`; it never invoked Docker Compose or MiniStack. The UI nevertheless announced a successful deployment. The new interface labels this operation **Stage package** and displays **Not provisioned** in sandbox details. A real deployed/running state must be based on an orchestrator and observed service state.

## Problems corrected

| Finding | Resulting behavior |
| --- | --- |
| Duplicate checks used application names and performed a separate check before writing. Two near-simultaneous uploads could pass the same check. Renaming identical contents bypassed name matching. | Normalized file contents and environment are fingerprinted. Checks and writes are serialized. Identical backend packages return the existing record, including when uploaded with another archive name/compression. The desktop prevents duplicate local packages and shows name conflicts before saving. |
| Desktop validation was stronger than backend extraction. Backend requests could bypass file count, expanded-size, manifest and path checks. Deletion accepted unchecked path segments. | Shared validation is used in both processes. Unsafe paths, symlinks, reserved metadata names, missing manifests, excessive sizes and unreviewed sensitive files are rejected. Sandbox deletion requires a valid UUID and an existing record inside the configured root. |
| Extraction published a directory before all files and metadata had been written. | New stages are written in a temporary directory and published with an atomic rename. Failed stages are cleaned up. |
| Electron converted archives to base64 JSON and did not check HTTP status or apply a timeout. Save also automatically tried to deploy, then swallowed failures. | Explicit staging sends multipart bytes, checks response status and shows errors. Saving remains local and works offline. A timeout tells the user to refresh before retrying, because the backend may have completed the stage. |
| The interface had a large intake panel, permanent guide, repeated explanatory text and decorative content on the main screen. There was no backend sandbox view. | Applications and Sandboxes are separate views with search, filters, details and compact actions. Intake is opened when needed; the guide lives behind a button. Offline sandbox records are marked as cached. |
| Platform service ports were published on every host interface. Runtime directories could enter Git and Docker build context. | Backend and MiniStack are bound to loopback. Sandbox directories are ignored by Git and excluded from the image build context. The API rejects browser-origin requests. |

## Remaining work before real sandbox deployment

1. **Provisioning is still absent.** Add jobs with `staged → provisioning → running/stopped/failed` states, persisted logs, cancellation and restart recovery. The UI must use actual runtime observations rather than filenames or metadata to decide that a sandbox is running.
2. **Compose semantics are not validated.** Current checks establish safe files and readable manifests. Before executing a package, validate its Compose model and enforce allowed mounts, privileges, networks, resource limits and capabilities. Do not execute uploaded Compose files directly with unrestricted host access.
3. **The MiniStack Docker socket is a powerful trust boundary.** It remains mounted for the existing Lambda setup. Keep it in trusted infrastructure and keep uploaded application containers away from that socket. For adversarial testing, use a dedicated execution worker/VM with an explicit sandbox policy. Docker documents the authority available through its daemon in [Docker Engine security](https://docs.docker.com/engine/security/).
4. **The local API has no authentication.** Loopback binding and browser-origin rejection reduce accidental exposure but do not authenticate other local programs. Add a desktop session credential before supporting remote clients or untrusted local users.
5. **Persistence and duplicate locking assume one process.** The current serial queue prevents races within the single desktop/backend process. Use SQLite/PostgreSQL transactions and unique constraints if multiple writers, replicas, version histories or many simultaneous uploads are added. Large/many packages also warrant upload concurrency limits and a streaming archive reader.
6. **Package validation is not a security scanner.** Checks do not evaluate Dockerfile behavior, dependency integrity, code safety or whether an industrial model is complete. Those belong in the next validation/provisioning layer.

## Bundled AWS sample observations

These are review findings in the test target; the uploaded sample itself was not rewritten or executed.

- `AWS_ENDPOINT_URL=http://ministack:4566` works only when the sample services share a Docker network with a `ministack` alias. A separate Compose project gets its own default network, so extracting or independently running this sample does not establish that connection. See [Networking in Compose](https://docs.docker.com/compose/how-tos/networking/). The provisioner needs an explicit network arrangement or a MiniStack instance per sandbox.
- Fixed `container_name` values and published ports 8080, 8081 and 5432 will collide if two instances are launched. Generate instance-specific project names and host port mappings, and avoid fixed container names.
- The sample `frontend-service` is currently a JSON gateway. It parses upstream responses and sends a new default-200 response even when the API returned an error. Preserve upstream status and add request timeouts when using it to evaluate availability.
- `/services/status` reports `ministack: online` even when each AWS request failed and was replaced with `null`. Report `unknown/unreachable/degraded` from observed calls instead of claiming healthy infrastructure.
- PostgreSQL is declared and `DATABASE_URL` is supplied, but the reviewed API source contains no database client or queries. It is currently an unused component, not evidence of a functioning application database.
- Fixed bucket/table/function names share resources across instances attached to the same MiniStack. Namespace them per sandbox or use isolated MiniStack instances before testing multiple applications.

## Verification

The automated suite covers archive validation, path-scoped deletion, atomic staging behavior, legacy records, concurrent duplicate requests, HTTP status handling and backend-client failures. The hidden Electron test uses a real temporary backend and temporary application library to verify native intake, explicit staging, sandbox listing, full restart persistence, search/filter controls, offline behavior and compact layout. No real Docker sandbox deployment is claimed by those tests.
