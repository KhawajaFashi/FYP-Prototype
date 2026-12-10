# Inline AI planning workspace

AI planning now occupies the sandbox workspace, alongside Analysis. Both the sidebar entry and Analysis -> Plan security tests navigate to it. There is no additional planning popup.

- **Setup:** objective, refresh/reuse workflow and compact target cards. Advanced settings holds the assumed origin and optional impact proposals. Generate remains in the footer while the form scrolls.
- **Plan:** one list of steps and one inspector with Overview, Prerequisites and References. Only the selected step's details are shown. Draft, outdated and snapshot-based qualifications remain visible; AI rationale is unverified.
- **Evidence:** local model status, source/discovery/knowledge references, token measurements, validation and limits. Technical IDs and long notes are kept out of Setup.

Both existing workflows use the same orchestration and backend APIs. No planning, freshness, scope or execution permissions were changed. Draft selections and in-flight work survive sidebar navigation and background sandbox-status refreshes. Returning to planning rechecks saved evidence/model availability without clearing the draft. Closing the sandbox prevents later client workflow stages; an already submitted backend inference is not cancelled by hiding or closing the UI.

Verification is in `docs/planning-inline-evidence`: labelled mock interaction checks and a separate live read-only check of the saved FUXA plan/export. This UI change does not require another inference or industrial deployment test.


## Background refresh and saved-plan timestamps

Refreshing the sandbox list updates runtime indicators in place. It does not rebuild the open workspace or reactivate its Analysis/AI planning controller. Scroll, selected steps, expanded details and focus remain in place across background updates. Planning also retains its scroll position when unchanged metadata is reread.

Saved plans show their recorded generation date/time in the device's local timezone. Reading a plan does not display time-based Outdated or Snapshot-based badges/banners. Generation and evidence validation still enforce backend checks, and exported reports retain their original provenance/qualification fields. Only clock-aging prose is omitted from the viewer; model-claim and prerequisite warnings remain.

Regression evidence: `docs/workspace-refresh-evidence/mock-workflow.json` includes 20 native UI checks with three dedicated refresh/timestamp cases. These are labelled mock backend checks and do not run industrial discovery or inference.
