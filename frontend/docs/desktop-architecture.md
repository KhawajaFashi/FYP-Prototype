# CRUCIBLE desktop architecture

Electron runs on the Windows host. Its Node.js main process owns native dialogs and the local package library. The renderer communicates through a named preload IPC bridge, with direct Node.js access disabled, context isolation enabled and sandboxing enabled.

```mermaid
flowchart LR
  Launcher[Root npm start] --> Compose[Docker Compose]
  Launcher --> Desktop[Electron on Windows]
  Compose --> Backend[Node.js backend container]
  Backend --> Runtime[Isolated industrial scenarios]
  Backend -. optional cloud profile .-> MiniStack[MiniStack]
  Desktop --> UI[Desktop renderer]
  UI --> IPC[Preload IPC bridge]
  IPC --> Main[Electron Node.js main process]
  Main --> Disk[Package library on disk]
  Main -->|Multipart staging and sandbox list| Backend
  Backend -. Future provisioning .-> MiniStack
  Backend -. Future planner API .-> Python[Python FastAPI]
```

The launcher waits for Compose to finish starting the services before opening Electron. Compose has only `backend` and `ministack` services. The interface loads allowlisted local resources through `crucible://app/index.html`.

## Implemented bridge

`window.crucible.applications` exposes `list()`, `save(input)`, `remove(id)`, `export(id)` and `stage(id)`. The compatibility alias `deploy(id)` calls staging and does not provision a runtime. `window.crucible.sandboxes` exposes `list()` and `remove(id)`. `window.crucible.files` exposes `chooseArchive()`, `chooseFolder()` and `saveArchive(input)` for saving the example package.

`save(input)` accepts a name, environment (`ics` or `web`), archive bytes, display filename and sensitive-file acknowledgement. Node.js checks the ZIP independently, generates an application ID, and writes `metadata.json` and `package.zip`. The renderer cannot choose an internal storage path or execute commands.

Archive and folder selection use OS dialogs. Node.js reads the chosen files, applies the prototype limits, and returns bytes to the renderer for review. ZIP drag-and-drop follows the same main-process validation when saved.

`list()` returns metadata without loading every archive into the renderer. `export(id)` uses a native save dialog. Confirmed `remove(id)` deletes the saved copy within the library. Ordinary launches use `%APPDATA%\CRUCIBLE`; `CRUCIBLE_DATA_DIR` overrides the location for isolated testing.

## Backend runtime

The backend exposes `/health`, `POST /api/packages/stage`, `GET /api/sandboxes` and `DELETE /api/sandboxes/:id`. The older `/api/packages/deploy` route remains a compatibility staging route. Electron resolves a saved application ID through `ApplicationStore.archivePath(id)` and sends the actual bytes with multipart HTTP. It checks the response status and uses a bounded request timeout.

`shared/archive.mjs` validates ZIP paths, counts, expanded size, required manifests and sensitive-file acknowledgement in both processes. File paths and contents are hashed in a stable order, including environment type, so archive names, compression and an enclosing project folder do not defeat duplicate prevention. Local saves and backend staging each serialize mutation checks with their writes. The current architecture assumes one writer process per library; multiple backend replicas require a transactional store and uniqueness constraints.

The backend stages into a temporary directory and renames it only after writing the full package and metadata. Legacy staged records remain readable. Their content fingerprints are computed from extracted files for duplicate checks; older duplicates are marked, not removed. Staging records have `runtimeStatus: not_provisioned` because no runtime deployment exists yet.

The renderer loads only allowlisted local files. Its package utility re-exports the portable shared module through the custom protocol; archive validation and backend networking remain in Node.js.

Add provisioning as asynchronous, cancellable jobs with state separate from the package library. Validate deployment manifests, generate per-sandbox Compose project/network/port settings, apply execution policies and observe container state before reporting `running`. Staging currently checks readable manifests and file presence, not full Compose semantics.

When the Python FastAPI planner becomes available, the Node.js orchestration service can send sandbox observations and receive planning results, execution state and evidence. Expose job summaries and findings to the renderer through named IPC operations.

See [the current Phase 1 guide](../../docs/phase1-implementation.md) for the implemented industrial runtime, reset, log retrieval and isolated scenario viewer.

## Development

The backend is organized into routes, controllers, services and a filesystem
model. See [the backend code guide](../../docs/backend-code-guide.md) for the
request flow. `sandboxes.refresh()` uses the same list handler but returns plain
error details for the connection indicator. Only failed connections mark it
offline; HTTP errors retain their actual operation message. Successful mutations
invalidate older refresh responses, and confirmed deletion removes the local row
without an immediate extra list request.

Use root `npm start` for the combined stack and desktop, or `npm --prefix frontend start` for Electron alone. Renderer edits can be reloaded from the View menu; main/preload changes require an app restart.
