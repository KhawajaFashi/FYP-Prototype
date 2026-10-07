# CRUCIBLE Electron frontend

This folder contains CRUCIBLE's desktop interface, Electron main process, preload bridge and local package library. The interface is rendered with HTML, CSS and JavaScript inside an Electron window. Native file dialogs and disk storage are provided by Node.js through the preload IPC bridge.

## Run

From `C:\Users\ZBOOK\Documents\FYP\FYP-Prototype`:

```powershell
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

The renderer has no direct Node.js or filesystem access. Electron's main process validates uploads independently before writing them. The Docker backend is currently a health-check service; transferring packages to it and provisioning MiniStack will be added later. See [desktop architecture](docs/desktop-architecture.md).

## Verification

```powershell
npm --prefix frontend test
npm --prefix frontend run test:desktop
```

The smoke test uses an isolated temporary library and hidden Electron windows, verifies native archive/folder intake, disk persistence across a full restart, export and removal, then closes the app. Native dialog results are stubbed while the IPC and filesystem operations run for real. The test captures `docs/desktop-preview.png`.
