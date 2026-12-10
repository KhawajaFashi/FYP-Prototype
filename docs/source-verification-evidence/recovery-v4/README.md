# Recovery-v4 source verification repair â€” 9 December 2026

The FUXA rebuild for tank recovery produced a new immutable image ID. The selected server source was unchanged, but the new image had not been reviewed and added to the source manifest. Analysis correctly withheld source verification. The planning UI then hid that cause behind an incorrect request to refresh again.

## Review and fix

`image-review.json` records all twelve selected server file hashes and the Node executable hash copied from a never-started container with networking disabled. Every selected hash matches the retained source manifest; Node matches the previously reviewed executable. No application code was run during this review. The manifest now permits this exact immutable image ID. Unknown images and changed selected files remain blocked; image tags and version strings cannot bypass the check.

Planning now preserves the actual source-verification failure in both the renderer workflow and backend API. Incomplete results after a refresh direct the user to Analysis evidence instead of another identical refresh. No source checks, freshness checks, model validation, or execution boundaries were removed.

## Regression verification

192 backend/script tests and 46 frontend tests passed. Regression cases cover the reviewed recovery image, changed file rejection, unreviewed image rejection, source-check diagnostics, and incomplete refreshed evidence. The native desktop workflow evidence is stored in `live/`.

## Future image rebuilds

Update: the maintained build commands now perform this comparison and registration automatically before publishing the normal tag. See [the build workflow](../../fuxa-build-verification.md). The manual review procedure below describes the trust requirements; it is no longer needed for matching builds through those commands.

A rebuilt image must be independently reviewed before adding its immutable ID. Copy and hash all approved source files and the reader executable from a never-started container. If source differs, review/update the supported source profile and graph rather than claiming compatibility. Refresh Analysis after registering a reviewed image. Do not automatically trust image tags, product versions, or arbitrary new image IDs.

## Live desktop acceptance

The actual Refresh Analysis and plan action passed: real local-model generation, validated/saved six-target proposal, native JSON export, no renderer errors, and all eight sandbox container IDs, start times and restart counts unchanged. No attacks were executed. See `live/workflow.json`, `live/accepted-plan.png`, and `acceptance.json`.
