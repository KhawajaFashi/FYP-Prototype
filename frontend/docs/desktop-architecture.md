# CRUCIBLE desktop architecture

The app separates the interface from local orchestration. Electron's main process is the Node.js backend host. The UI remains a renderer with no direct filesystem, process or Node.js access.

```mermaid
flowchart LR
  UI[Desktop interface] --> IPC[Preload IPC bridge]
  IPC --> Node[Electron main and Node.js services]
  Node --> Disk[Package library on disk]
  Node -. Future integration .-> Docker[Docker and MiniStack provisioning]
  Node -. Future HTTP integration .-> Python[Python FastAPI planner and attack engine]
```

## Implemented bridge

`window.crucible.applications` exposes `list()`, `save(input)`, `remove(id)` and `export(id)`. `window.crucible.files` exposes `chooseArchive()`, `chooseFolder()` and `saveArchive(input)` for exporting the example package.

`save(input)` accepts a name, environment (`ics` or `web`), archive bytes, a display filename and sensitive-file acknowledgement. Node.js independently checks the ZIP, generates the application ID and file metadata, writes the package, and returns metadata. The renderer cannot choose an internal storage path or execute commands.

Archive and folder selections use OS dialogs. Node.js reads the selected files, enforcing the prototype limits, and returns bytes to the renderer for review. Archive drag-and-drop is still handled by the renderer, followed by the same main-side save validation.

`list()` returns metadata without loading every archive into UI memory. `export(id)` resolves the archive through the store and uses a native save dialog. Confirmed `remove(id)` deletes the saved copy within the application's library.

## Provisioning integration

Add a Node.js provisioning service under `electron/services/`. Its input should be a saved application ID, not a path supplied by the UI. Resolve the package with `ApplicationStore.archivePath(id)`, perform deployment-specific validation, and then stage a separate sandbox working directory.

Add explicit bridge operations for starting a provisioning job and reading its status. Keep Docker/MiniStack work asynchronous and cancellable. Store job state independently of uploaded packages; do not overwrite the intake library. Nothing in the current app performs provisioning.

## Python integration

Add a service client in Node.js when FastAPI becomes available. The Node.js orchestrator can send structured sandbox observations to Python and receive planning results, execution state and evidence. The renderer should receive job summaries and findings through named bridge operations.

Keep platform scope and action enforcement in the execution services. Desktop IPC isolation provides a process boundary for the interface; it does not replace the project's sandbox or action-policy controls.

## Development

Use `npm start` for the desktop app. Renderer edits can be reloaded; main/preload changes require an app restart. Use `npm run preview:web` only for the optional browser preview. Set `CRUCIBLE_DATA_DIR` to a test directory when deliberately testing an alternate library; ordinary launches use the operating system's CRUCIBLE app-data directory.
