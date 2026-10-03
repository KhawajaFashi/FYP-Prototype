# CRUCIBLE desktop application

CRUCIBLE runs as an Electron desktop app with a Node.js main process. The existing interface is its renderer. ZIP and folder intake, review, disk storage, export and removal are functional. Sandbox provisioning and the Python attack pipeline are future integrations.

## Run the desktop app

Requires Node.js 22.12 or newer. Dependencies are already installed in this workspace. Electron downloads its runtime on the first launch if needed.

```powershell
cd "C:\Users\ZBOOK\Documents\FYP\FYP Prototype\frontend"
npm start
```

After cloning onto another computer, run `npm ci` first. No localhost server is needed for the desktop app. `npm run dev` also launches Electron. Use Ctrl+Shift+I for developer tools and Ctrl+R to reload renderer changes. Restart Electron after changing main-process or preload code.

The app currently runs from source. A distributable installer has not been built.

## Node.js backend integration

- `electron/main.mjs` owns the desktop window, native dialogs, application lifecycle and IPC handlers.
- `electron/preload.cjs` exposes specific operations to the UI through `window.crucible`.
- `electron/services/application-store.mjs` validates and persists ZIPs plus JSON metadata. `ApplicationStore.archivePath(id)` gives Node.js services the package path for later provisioning.
- `electron/services/file-intake.mjs` reads selected archives and folders with size, count and symbolic-link checks.
- Add MiniStack/Docker orchestration under `electron/services/`, called through explicit IPC operations. Keep long-running work asynchronous and expose job state to the renderer.
- Later, Node.js can call FastAPI for the Python AI planner and attack engine. The renderer should continue to use the preload API.

See `docs/desktop-architecture.md` for the contracts and integration points.

## Local storage

On Windows, packages live under `%APPDATA%\CRUCIBLE\applications\<application-id>\`:

```text
metadata.json   Name, environment, file list, size and save date
package.zip     Original ZIP, or ZIP generated from a selected folder
```

Packages survive desktop app restarts and are independent of browser storage. Node.js derives metadata from the actual archive. A save is committed by renaming a completed temporary directory. Intake never extracts or executes the package. Keep originals as backups.

Previously saved browser-preview packages stay in that browser. Export them there and import the ZIP into the desktop app if needed.

## Upload format

Use a ZIP containing Compose configuration, Dockerfiles, source and component folders. Folder selection provides an equivalent input. Accepted root manifests are `compose.yaml`, `compose.yml`, `docker-compose.yaml` and `docker-compose.yml`.

Industrial IT/OT scenarios also require `topology.yaml` and `scenario.yaml`. Their schemas will be finalized with the sandbox layer. The example in the guide is a static HMI packaging demonstration, not a complete PLC/SCADA testbed.

Limits: 100 MB compressed, 100 MB reported unpacked size, 3,000 files and 1 MB per root manifest. Review checks file presence and readable, nonempty configuration, not YAML semantics or deployment compatibility. Credential filename warnings are advisory, not a secret scanner. Provisioning needs additional deployment-specific validation.

Future inputs can include repositories pinned to a commit and registry images pinned to a digest, accompanied by Compose and scenario context.

## Verification

```powershell
npm test
npm run test:desktop
```

Tests cover package checks and Node.js disk storage. The desktop smoke test launches real Electron with isolated workspace data, stubs native dialog selections, and exercises actual IPC and filesystem operations, exports, removal, and persistence across a full app restart. Temporary test data is removed afterward. `docs/desktop-preview.png` is captured by this test.

## Optional browser preview

From the primary project directory, `docker compose up --build -d` starts the frontend container with the backend and MiniStack. The interface is available at http://localhost:5173. The container serves this browser interface; Electron runs on the host operating system. Use `npm run desktop` from the primary project directory to start Compose and then Electron together.

For a standalone browser preview without Docker:

```powershell
npm run preview:web
```

Open http://127.0.0.1:5173. This mode is available for responsive UI work and uses its own IndexedDB storage instead of the desktop library.

## Runtime boundaries

The renderer has Node integration disabled, context isolation enabled and Chromium sandboxing enabled. The preload bridge exposes named operations instead of raw IPC. Main verifies the sender and serves only known UI files through `crucible://app`. A content security policy prevents remote script loading. No Docker execution, AI planning or attacks run yet.

Electron reference: https://www.electronjs.org/docs/latest/tutorial/tutorial-preload

JSZip is used on both sides of the intake flow. Its browser distribution and license are in `vendor/`. Exact Electron, Playwright and JSZip versions are recorded in `package-lock.json`.
