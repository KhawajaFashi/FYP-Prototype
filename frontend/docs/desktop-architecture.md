# CRUCIBLE desktop architecture

Electron runs on the Windows host. Its Node.js main process owns native dialogs and the local package library. The renderer communicates through a named preload IPC bridge, with direct Node.js access disabled, context isolation enabled and sandboxing enabled.

```mermaid
flowchart LR
  Launcher[Root npm start] --> Compose[Docker Compose]
  Launcher --> Desktop[Electron on Windows]
  Compose --> Backend[Node.js backend container]
  Compose --> MiniStack[MiniStack container]
  Desktop --> UI[Desktop renderer]
  UI --> IPC[Preload IPC bridge]
  IPC --> Main[Electron Node.js main process]
  Main --> Disk[Package library on disk]
  Main -. Future package and job API .-> Backend
  Backend -. Future provisioning .-> MiniStack
  Backend -. Future planner API .-> Python[Python FastAPI]
```

The launcher waits for Compose to finish starting the services before opening Electron. Compose has only `backend` and `ministack` services. The interface loads allowlisted local resources through `crucible://app/index.html`.

## Implemented bridge

`window.crucible.applications` exposes `list()`, `save(input)`, `remove(id)` and `export(id)`. `window.crucible.files` exposes `chooseArchive()`, `chooseFolder()` and `saveArchive(input)` for saving the example package.

`save(input)` accepts a name, environment (`ics` or `web`), archive bytes, display filename and sensitive-file acknowledgement. Node.js checks the ZIP independently, generates an application ID, and writes `metadata.json` and `package.zip`. The renderer cannot choose an internal storage path or execute commands.

Archive and folder selection use OS dialogs. Node.js reads the chosen files, applies the prototype limits, and returns bytes to the renderer for review. ZIP drag-and-drop follows the same main-process validation when saved.

`list()` returns metadata without loading every archive into the renderer. `export(id)` uses a native save dialog. Confirmed `remove(id)` deletes the saved copy within the library. Ordinary launches use `%APPDATA%\CRUCIBLE`; `CRUCIBLE_DATA_DIR` overrides the location for isolated testing.

## Backend work to add next

The container backend currently exposes `/health`; it does not receive packages or provision sandboxes. Add an API for package transfer and job submission, called from Electron's main process. Use `ApplicationStore.archivePath(id)` to read an existing package, rather than accepting a disk path from the renderer. The container needs the actual bytes or an explicitly configured shared location; it cannot automatically access the Windows app-data library.

Keep provisioning asynchronous and cancellable, with job state separate from the package library. Validate deployment manifests before staging a sandbox working directory and invoking MiniStack.

When the Python FastAPI planner becomes available, the Node.js orchestration service can send sandbox observations and receive planning results, execution state and evidence. Expose job summaries and findings to the renderer through named IPC operations.

## Development

Use root `npm start` for the combined stack and desktop, or `npm --prefix frontend start` for Electron alone. Renderer edits can be reloaded from the View menu; main/preload changes require an app restart.
