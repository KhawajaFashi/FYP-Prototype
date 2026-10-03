# CRUCIBLE FYP prototype

The primary project contains the Node.js backend, MiniStack, and the CRUCIBLE frontend under `frontend/`.

## Run all Compose services

From this project directory, with Docker Desktop running:

```powershell
docker compose up --build -d
```

Services:

| Service | Address | Purpose |
| --- | --- | --- |
| Frontend | http://localhost:5173 | Browser version of the application intake interface |
| Backend | http://localhost:5000/health | Node.js backend and HTTP health endpoint |
| MiniStack | http://localhost:4566 | Local cloud emulation |

The frontend waits for the backend health check. UI JavaScript, CSS, and HTML are mounted read-only for development; refresh the browser after editing. Rebuild for changes to the static server, Dockerfiles or dependency setup. No application upload or provisioning API has been connected yet. The browser frontend stores packages in IndexedDB.

```powershell
docker compose ps
docker compose logs -f
docker compose down
```

## Run the Electron desktop app with the services

Electron runs on the host operating system. The frontend container serves the browser interface; it does not create a Windows desktop window.

After installing Node.js 22.12 or newer, install the frontend dependencies once if needed:

```powershell
npm --prefix frontend ci
```

Start Compose and then open Electron with one command:

```powershell
npm run desktop
```

This leaves containers running when the desktop window closes. Use `npm run stack:down` to stop them. To open only Electron without changing the containers, run `npm --prefix frontend start`.

The desktop app retains its native file dialogs, IPC bridge and on-disk package library under `%APPDATA%\CRUCIBLE\applications`. Browser and desktop libraries are separate. Export and re-import a ZIP to move a package between them.

## Development and verification

The existing `npm run dev` starts the backend with nodemon. `npm run stack:up` builds and starts all Compose services. `npm run stack:down` stops this stack.

```powershell
npm --prefix frontend test
npm --prefix frontend run test:desktop
docker compose config --quiet
```

See `frontend/docs/desktop-architecture.md` for Node.js provisioning and future Python/FastAPI integration points. Docker/MiniStack provisioning of uploaded packages and the AI attack pipeline remain future work.
