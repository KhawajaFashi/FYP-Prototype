# CRUCIBLE desktop prototype

CRUCIBLE uses an Electron desktop interface, Node.js services and an isolated industrial Docker environment. The primary project folder is `C:\Users\ZBOOK\Documents\FYP\FYP-Prototype`.

## Start the application

Install Node.js and Docker Desktop, with Docker Desktop running. On a fresh checkout, install both sets of dependencies:

```powershell
cd "C:\Users\ZBOOK\Documents\FYP\FYP-Prototype"
npm ci
npm --prefix frontend ci
npm start
```

`npm start` builds and starts the backend through Docker Compose, waits for the backend health check, then opens the native CRUCIBLE Electron window. `npm run dev` and `npm run desktop` use the same launcher.

Electron runs on Windows. Compose runs the Node.js backend on port 5000. MiniStack is optional under the cloud profile and is not part of the industrial MVP. There is no browser frontend service or UI server on port 5173.

Closing the desktop window leaves the service containers running. Stop them with:

```powershell
npm run stack:down
```

## Develop individual components

| Command from the project root | Behavior |
| --- | --- |
| `npm start` | Start the container services, then open Electron |
| `npm --prefix frontend start` | Open Electron alone for interface development |
| `npm run stack:up` | Start the default backend service |
| `npm run dev:backend` | Run the Node.js backend locally with nodemon |
| `npm run stack:down` | Stop and remove the project service containers |

`docker compose up --build -d` starts the service containers. Use `npm start` when you also want the desktop window; Docker Compose cannot launch a native Windows desktop window from a Linux container.

## Current functionality

The desktop interface accepts a ZIP archive or a project folder through native file dialogs, reviews the package, and saves it using Electron's Node.js main process. ZIP drag-and-drop is also supported. Saved packages persist in `%APPDATA%\CRUCIBLE\applications` and can be viewed, exported or removed after restarting the app.

Applications and Sandboxes are separate views. The application library supports search, environment filters, duplicate-name warnings and content-based duplicate prevention. Saving retains a package locally; the explicit **Stage package** action transfers it to the backend through multipart HTTP. The sandbox view lists existing backend records, supports search, refresh, status filtering and confirmed removal, and marks older duplicate records.

The backend first stages packages, then starts them through a restricted Compose policy. All required services and health checks determine runtime status. The FUXA demo uses exactly one uploaded SCADA application, a SCASS Modbus PLC and a process dashboard, across seven services. Start, stop, reset, log retrieval and ownership-checked runtime deletion are available. The Python FastAPI planner remains future work.

Backend and MiniStack ports are bound to loopback for local desktop use. The backend rejects browser-origin requests, but this prototype does not implement authentication; keep its API local. Existing uploaded packages and staged directories are preserved. New duplicate staging requests return the existing sandbox instead of extracting another copy.

See [frontend/README.md](frontend/README.md) for package requirements and [desktop architecture](frontend/docs/desktop-architecture.md) for the IPC and backend boundaries.

## Verification

```powershell
npm test
npm --prefix frontend run test:desktop
docker compose config --services
```

The desktop smoke test opens a hidden Electron instance and a temporary backend on an ephemeral loopback port. It checks native intake, persistence, duplicate prevention, real package staging, sandbox listing, offline behavior and the compact layout, then closes both processes. It does not start Docker or modify real sandbox data.

See [the implementation review](docs/approach-review.md) for the current architecture, fixes and remaining provisioning work.

See [the backend code guide](docs/backend-code-guide.md) for the MVC structure,
request examples and how the Electron connection differs from a browser client.
Nodemon watches backend source only; staging and deletion do not restart the API.

## Industrial Phase 1

New application uploads now receive the fixed industrial infrastructure automatically.
Users supply an application Compose file and compatible image/source; topology and
scenario files are provided by CRUCIBLE. See [the upload workflow](docs/upload-into-fixed-environment.md)
and [the current FYP-1 checklist](docs/fyp1-current-checklist.md). Try the
`samples/pipeline-monitor` or `samples/uploaded-fuxa` folder through Add application.

See [Phase 1 implementation](docs/phase1-implementation.md) for the selected software, SCASS integration, isolation boundary, packaging recipes and run instructions. Run `npm run industrial:build` before starting the maintained pipeline scenario. Use `npm run test:phase1` for the live industrial acceptance test and recorded evidence.

The FUXA process dashboard includes pressure/pump simulation inputs, confirmed controller readback, stale-data indicators and a clear uploaded-FUXA source label. See [the FYP-1 demonstration guide](docs/fyp1-demonstration.md).

## Phase 2 discovery foundation

Start an environment and choose **Discover assets** in its sandbox details. Review the topology, actual network inventory, read-only endpoint checks and configured device connections, then export JSON. **View topology** reopens saved evidence and flags it outdated when appropriate. See [Phase 2 implementation](docs/phase2-implementation.md) and [current checklist](docs/phase2-checklist.md). Run `npm run test:phase2` for the native end-to-end acceptance workflow. This milestone does not include AI attack planning or full product/version fingerprinting.

## Security knowledge

After discovering the environment, open **Security knowledge** in sandbox details and choose **Build security context**. The reviewed local catalog matches software versions, protocols and recorded industrial links, retains unknown prerequisites, and exports JSON for later phases. It does not plan or execute attacks. See [the guide](docs/security-knowledge.md) and [completion checklist](docs/security-knowledge-checklist.md).

## Phase 4 local AI planning

Start local Ollama with the installed model, then use **AI attack planning** in sandbox details after fresh discovery and security-context generation. Electron selects the objective/origin/scope; a Python/FastAPI service requests a structured local-model proposal; Node validates and stores it. No attack executor is connected. See [the guide](docs/phase4-ai-planning.md) and [checklist](docs/phase4-checklist.md).

## Petroleum terminal demo (FYP-1)

FUXA rebuilds through `npm run tank:build` and `npm run industrial:build` now verify and register compatible immutable images before publishing the normal tag. Changed server code or reader executables stop the build for review. See [automatic FUXA source verification](docs/fuxa-build-verification.md).

Build the maintained images with `npm run tank:build`, then choose **Sandboxes → Add FUXA demo**. The default demo now contains a native FUXA petroleum tank view with receipt/transfer controls, a separate inventory process, virtual PLC and controlled Modbus path. Existing pipeline records remain available as legacy experiments.

See [scenario sources and limits](docs/petroleum-tank-scenario.md), [demonstration steps](docs/petroleum-tank-demonstration.md) and [acceptance checklist](docs/petroleum-tank-checklist.md). `npm run test:phase1`/`npm run test:tank` verify the new full workflow; `npm run test:phase1:legacy` retains the old pipeline verification.


Phase 4 evaluation: `npm run evaluate:phase4` generates a read-only audit of retained plans. Explicit live multi-objective evaluation is documented in [the evaluation guide](docs/phase4-evaluation.md). Automated validation is separate from factual accuracy and human review.
