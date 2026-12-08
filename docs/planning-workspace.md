# Inline AI planning workspace

AI planning now occupies the sandbox workspace, alongside Analysis. Both the sidebar entry and Analysis -> Plan security tests navigate to it. There is no additional planning popup.

- **Setup:** objective, refresh/reuse workflow and compact target cards. Advanced settings holds the assumed origin and optional impact proposals. Generate remains in the footer while the form scrolls.
- **Plan:** one list of steps and one inspector with Overview, Prerequisites and References. Only the selected step's details are shown. Draft, outdated and snapshot-based qualifications remain visible; AI rationale is unverified.
- **Evidence:** local model status, source/discovery/knowledge references, token measurements, validation and limits. Technical IDs and long notes are kept out of Setup.

Both existing workflows use the same orchestration and backend APIs. No planning, freshness, scope or execution permissions were changed. Draft selections and in-flight work survive sidebar navigation and background sandbox-status refreshes. Returning to planning rechecks saved evidence/model availability without clearing the draft. Closing the sandbox prevents later client workflow stages; an already submitted backend inference is not cancelled by hiding or closing the UI.

Verification is in `docs/planning-inline-evidence`: labelled mock interaction checks and a separate live read-only check of the saved FUXA plan/export. This UI change does not require another inference or industrial deployment test.
