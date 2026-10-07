# CRUCIBLE desktop prototype

CRUCIBLE uses an Electron desktop interface, Node.js services and a Docker-based MiniStack environment. The primary project folder is `C:\Users\ZBOOK\Documents\FYP\FYP-Prototype`.

## Start the application

Install Node.js and Docker Desktop, with Docker Desktop running. On a fresh checkout, install both sets of dependencies:

```powershell
cd "C:\Users\ZBOOK\Documents\FYP\FYP-Prototype"
npm ci
npm --prefix frontend ci
npm start
```

`npm start` builds and starts the backend and MiniStack through Docker Compose, waits for the backend health check, then opens the native CRUCIBLE Electron window. `npm run dev` and `npm run desktop` use the same launcher.

Electron runs on Windows. Compose runs the Node.js backend on port 5000 and MiniStack on port 4566. There is no browser frontend service or UI server on port 5173.

Closing the desktop window leaves the service containers running. Stop them with:

```powershell
npm run stack:down
```

## Develop individual components

| Command from the project root | Behavior |
| --- | --- |
| `npm start` | Start the container services, then open Electron |
| `npm --prefix frontend start` | Open Electron alone for interface development |
| `npm run stack:up` | Start only the backend and MiniStack containers |
| `npm run dev:backend` | Run the Node.js backend locally with nodemon |
| `npm run stack:down` | Stop and remove the project service containers |

`docker compose up --build -d` starts the service containers. Use `npm start` when you also want the desktop window; Docker Compose cannot launch a native Windows desktop window from a Linux container.

## Current functionality

The desktop interface accepts a ZIP archive or a project folder through native file dialogs, reviews the package, and saves it using Electron's Node.js main process. ZIP drag-and-drop is also supported. Saved packages persist in `%APPDATA%\CRUCIBLE\applications` and can be viewed, exported or removed after restarting the app.

The containerized backend currently exposes `/health`. Package transfer to that backend, sandbox provisioning and testing are future integration work. The planned Python FastAPI planner and attack engine will be called by the Node.js orchestration layer.

See [frontend/README.md](frontend/README.md) for package requirements and [desktop architecture](frontend/docs/desktop-architecture.md) for the IPC and backend boundaries.

## Verification

```powershell
npm test
npm --prefix frontend run test:desktop
docker compose config --services
```

The desktop smoke test opens a hidden Electron instance with temporary application data, checks intake and persistence, and closes it. It does not start the Docker services.
