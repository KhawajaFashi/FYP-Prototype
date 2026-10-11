# CRUCIBLE Electron frontend

This folder contains CRUCIBLE's desktop interface, Electron main process, preload bridge and local package library. The interface is rendered with HTML, CSS and JavaScript inside an Electron window. Native file dialogs and disk storage are provided by Node.js through the preload IPC bridge.

## Run

From `C:\Users\ZBOOK\Documents\FYP\FYP-Prototype`:

```powershell
npm ci
npm --prefix frontend ci
npm start
```

The root launcher starts the Docker backend and MiniStack, then opens Electron. To work on the interface without starting containers:

```powershell
npm --prefix frontend start
```

There is no browser preview command or frontend Docker service. Electron loads packaged resources through `crucible://app/index.html`; a web server is not required for the interface.

## Application intake

Use a ZIP archive for a portable application package, or select a project folder using the native folder picker. Both methods allow review before saving. The prototype supports packages up to 100 MB of uncompressed contents and 3,000 files.

Include `compose.yaml` or `docker-compose.yml` at the package root. Include Dockerfiles, source and configuration for local builds. Industrial IT/OT scenarios also require `topology.yaml` and `scenario.yaml`. Web/cloud packages are an application type accepted by the desktop intake interface.

The checks establish file presence and readable manifests. Deployment-specific schema validation and sandbox provisioning are not implemented. Nothing uploaded is executed by the current intake flow.

## Persistence and backend integration

Saved packages are retained in `%APPDATA%\CRUCIBLE\applications`, each with `metadata.json` and `package.zip`. Restarting Electron preserves the library. Native export saves a copy to a location chosen by the user. Removing a saved application deletes the library copy.

The renderer has no direct Node.js or filesystem access. Electron's main process and the backend share the same archive validation and content fingerprint implementation. Duplicate names are rejected in the local library, and matching file contents cannot be saved again under a different name. Checks are serialized with writes so rapid repeated requests cannot create duplicates within the current single-process prototype.

The explicit **Stage package** action sends the saved ZIP to the backend through multipart HTTP. The Sandboxes view lists backend records, marks staged state accurately, and supports search, filtering, refresh and confirmed deletion. Removing a local application does not remove its backend copy; removing a staged sandbox does not remove the local application.

The backend client checks HTTP errors and applies a timeout. Offline sandbox lists are visibly marked as the last known records. The interface remains usable for local intake when the backend is unavailable. Set `CRUCIBLE_BACKEND_URL` before launching Electron to use an alternate backend. See [desktop architecture](docs/desktop-architecture.md).

## Verification

```powershell
npm --prefix frontend test
npm --prefix frontend run test:desktop
```

The smoke test uses an isolated library, temporary backend and hidden Electron windows. It verifies native archive/folder intake, persistence across full app and backend restarts, duplicate prevention, explicit staging, sandbox listing, search and filters, export, scoped removal, offline errors and the 800 px layout. Native dialog selections are stubbed; IPC, HTTP and filesystem operations run for real. Screenshots are written to `docs/desktop-preview.png`, `docs/sandboxes-preview.png` and `docs/desktop-compact-preview.png`.
