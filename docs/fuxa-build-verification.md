# FUXA source verification during maintained rebuilds

Use `npm run tank:build` for the maintained petroleum tank scenario, or `npm run industrial:build` for the legacy pipeline. Both route their FUXA component through `scripts/fuxa-source-build.mjs`. A raw `docker build` command bypasses this integration.

## What runs automatically

1. Build the maintained FUXA Dockerfile under a unique temporary tag. The normal FUXA tag is not changed yet.
2. Resolve its immutable image ID and create a never-started inspection container with networking disabled and a nonapplication entry point.
3. Copy all twelve approved server files and the Node executable out of that container. Hash bytes on the host; never run the built application's modules or interpreter for this verification.
4. Compare every source hash with the retained source manifest and Node with its explicitly reviewed executable hash. Reject missing, oversized, nonregular or mismatched files.
5. Save a verification record under `docs/source-verification-evidence/builds/`. Register the exact immutable image ID atomically only after all comparisons pass. Existing source-verification checks still inspect actual running file hashes during Analysis.
6. Publish the normal FUXA image tag from the verified immutable ID, then clean the temporary tag/container. Rechecking an already registered image leaves manifest bytes unchanged. Concurrent registry writers fail clearly instead of overwriting one another.

The builder does not restart or deploy sandbox services. After an intentional deployment change, Refresh Analysis and plan gathers current evidence as usual. Project, bootstrap or client-only changes with identical selected server and reader bytes no longer require a manual image-registration repair.

## When a build is rejected

If selected server code or Node changes, the build exits with the exact failed check before replacing the normal FUXA tag. The prior tag and source registry remain intact. Such a change needs a real source/runtime profile review; update the retained snapshot and Joern evidence where required. The build never substitutes new expected hashes just to accept changed code.

## Verification

A real maintained FUXA rebuild passed and its new immutable image ID was registered before publication. Reverification was idempotent. A deliberately altered `main.js` was rejected, preserving both the published tag and registry bytes. All eight running sandbox containers retained their IDs, start times and restart counts. Nine build-gate regression tests and the complete suite (201 backend/script + 46 frontend tests) passed.

See [live build acceptance](source-verification-evidence/builds/workflow-acceptance.json) and the per-image hash records in the same directory. The prior recovery-v4 manual image review remains historical evidence.
