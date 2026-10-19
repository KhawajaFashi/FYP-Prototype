# Understanding the CRUCIBLE backend

Runtime provisioning, reset and log retrieval have since been added through
`SandboxRuntimeService` and a separate Compose-policy helper. The MVC boundaries
described here remain the same. See [the Phase 1 guide](phase1-implementation.md)
for the current lifecycle, industrial scenario and acceptance checks.

The backend is a normal Express web API. Electron changes the client, not the
meaning of routes, controllers, services or models. There are no backend views:
the Electron renderer is the view in this MVC arrangement.

## Why deletion showed “backend unavailable”

The old development command let Nodemon watch the whole project. Sandbox folders
contain JSON metadata and uploaded JavaScript. Adding or deleting these files
triggered backend restarts; the container logs showed repeated restarts.

The sequence was:

1. `DELETE /api/sandboxes/:id` removed the files and returned success.
2. Nodemon detected the changed sandbox files and restarted Node.
3. The UI immediately requested the sandbox list during the restart gap.
4. The old UI treated every list error as “backend offline”.

`nodemon.json` now watches only `index.js`, `backend` and `shared` source files.
It ignores tests and sandbox folders and does not watch JSON metadata. Store
runtime data outside the watched source directories when changing the storage
location. Ordinary application uploads and deletion no longer restart Node.

The UI also uses a confirmed deletion response to remove that item locally. It
does not need an immediate extra GET to prove deletion. A revision number prevents
an earlier list response from restoring a deleted row or overriding a successful
operation with an old connection error. Concurrent refresh callers await the same
request. Later refreshes still synchronize the full list with the backend.

Only sandbox-list reads retry a temporary connection failure, up to twice with
250 ms and 750 ms delays. Writes are never automatically repeated. A timeout
means connection unconfirmed; an HTTP error means the server answered but could
not complete the operation. Cached records remain visible after a failed refresh.

## Where each responsibility lives

| File | Responsibility | Similar web-app code |
| --- | --- | --- |
| `index.js` | Choose port/storage location and listen | Your server entry point |
| `backend/app.mjs` | Create Express, connect middleware and routes | `app.js` |
| `backend/routes/sandbox.routes.mjs` | Map URLs to controllers; receive multipart files | Express router |
| `backend/controllers/sandbox.controller.mjs` | Read `req`, call service, send status and JSON | Controller functions |
| `backend/services/sandbox.service.mjs` | Validate packages, prevent duplicates, order operations | Business logic |
| `backend/models/sandbox.model.mjs` | Read/write JSON and package folders | Database model/repository |
| `backend/middleware/error-handler.mjs` | Convert errors to one consistent HTTP response | Error middleware |
| `shared/archive.mjs` and `shared/package.js` | Reusable ZIP, identity, manifest and path checks | Shared validation utilities |

The model currently uses files. A Mongoose model would use MongoDB instead, but
both have the same purpose: store and retrieve data. Controllers contain no file
operations. Models contain no `req` or `res`. Services know nothing about Express.

## Follow one deletion

Start with the route:

```js
router.delete('/sandboxes/:id', controller.remove);
```

The controller reads the route parameter and responds:

```js
async remove(req, res) {
  res.json({success: true, ...await service.remove(req.params.id)});
}
```

The service puts the deletion in the operation queue, calls
`model.deleteById(id)`, then returns `{removed: id}`. The model checks the ID,
checks that the record exists, and removes only that sandbox directory. If a
function throws, Express 5 forwards the rejected controller promise to the one
error handler. Missing IDs return 404; invalid IDs return 400; unexpected failures
return 500 with a generic public message and a private server log.

`SerialMutations.run()` is a promise queue, not a thread or another server. It
finishes one operation before starting the next. This prevents two simultaneous
staging requests from both deciding a package does not yet exist. List requests
also wait for deletion to finish, avoiding partially removed records. The queue
assumes one backend writer; multiple replicas would need database transactions
and unique constraints.

## Follow package staging

1. Multer receives one ZIP file within the size limit. `readArchive(req)` also
   supports the older base64 request format.
2. The controller converts request fields into a plain input object.
3. The service validates the name, environment and archive using shared helpers.
4. It compares a fingerprint of normalized file paths, bytes and environment.
   Matching contents return the existing sandbox, even if the ZIP was renamed
   or recompressed. The same name with different files returns 409.
5. The service creates metadata and asks the model to save the package.
6. The model writes a temporary folder and renames it after all files are ready.
   A failed write cleans up the temporary folder instead of publishing half a
   package.
7. The controller returns 201 for a new sandbox or 200 for an existing one.

The old `/api/packages/deploy` URL uses the exact same staging controller for
compatibility. It still does not provision containers or cloud resources.

## What Electron adds

In a browser web app, the frontend often calls `fetch('/api/...')` directly. Here:

```text
Electron renderer (HTML/CSS/JS)
  → preload: window.crucible.sandboxes.remove(id)
  → IPC: named message to the Electron main process
  → BackendClient: HTTP DELETE to the Express API
  → route → controller → service → model
  → JSON response back through the same chain
```

`frontend/electron/preload.cjs` exposes a small allowed API. The renderer cannot
use Node.js, arbitrary filesystem paths or raw IPC. `main.mjs` owns the native
window, dialogs and handlers. `BackendClient` owns backend HTTP requests and
timeouts. Docker runs Express and MiniStack; Electron runs on Windows.

Saving an application locally is a separate flow:

```text
renderer → preload → Electron main → ApplicationStore → local package library
```

It needs no Express call. **Stage package** explicitly transfers that saved copy
to the backend. Removing a staged sandbox keeps the local application copy.

`sandboxes.refresh()` returns a plain success/error envelope so the UI can read
HTTP status and error code reliably. Electron drops custom properties from thrown
Error objects across its bridge. The existing `sandboxes.list()` still returns an
array or throws for integrations. Both use the same IPC handler and HTTP method.
`frontend/src/sandbox-state.js` manages connection/list state; `app.js` renders it.

## Why some helpers look more complicated

Most extra checks protect the host from uploaded files: traversal paths, symlinks,
ZIP expansion limits and reserved metadata filenames. These checks are needed
because the backend accepts application packages, rather than ordinary form
fields. Their complexity comes from the upload feature, not from Electron or MVC.

Read the code in this order: route, controller, service, model, then shared helpers.
Future provisioning belongs in a separate service/job worker; the Python planner
can remain a separate FastAPI service. Controllers should continue to stay small.

## Verification

Run `npm test` and `npm --prefix frontend run test:desktop`. Tests cover the
HTTP routes, file persistence, duplicates, scoped deletion, queue ordering,
connection states and stale refresh races. A real Nodemon test checks that
uploaded JS/JSON changes and deletion do not restart Node, while backend source
edits do. The Electron test checks successful deletion stays connected, HTTP 500
shows an operation error, and a stopped backend shows offline.

References: [Nodemon watching/ignoring files](https://github.com/remy/nodemon),
[Express error handling](https://expressjs.com/en/guide/error-handling/), and
[Electron IPC](https://www.electronjs.org/docs/latest/tutorial/ipc).
