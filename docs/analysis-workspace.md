# Analysis workspace

Open a sandbox, choose **Analysis**, then **Run analysis**. One action discovers
assets, analyses source and matches security context. Existing snapshots use
**Refresh analysis**. Each stage shows its progress; incomplete discovery stops
the later stages and leaves the recorded evidence available.

- **Summary:** a compact snapshot, source-match status and links to the next view.
- **Assets:** searchable inventory; select one asset for software, addresses,
  endpoints and optional connection settings.
- **Security:** Relevant / Needs review / Excluded filters, five results per page,
  and a single Details / Evidence / Sources inspector. Matches are not confirmed
  vulnerabilities; unknown and version-excluded conditions remain distinct.
- **Graph:** on-demand Joern code graph or industrial network. Focus a known code
  region, search a function/file, select a node, zoom, drag the canvas, expand
  neighbours or retrieve a bounded excerpt. The visible graph is capped at 32
  nodes and uses only recorded edges. Layout is not an execution trace.
- **Evidence:** reviewed sources, recorded connections/checks, run/tool provenance,
  source identity, resource measurements and coverage. Technical hashes do not
  occupy the summary screen.

Export provides discovery or security-context JSON. Source-link copying is an
explicit action. No model, attack, reset or lifecycle operation is started by
Analysis. The existing freshness policy remains in effect, expressed as one
status and a direct refresh action instead of repeated warning paragraphs.

Restart the Electron desktop after updating, because the native resource
allowlist includes the new graph module. The UI uses no external graph CDN.

## Verification

`npm test` verifies the backend and frontend regressions.
`npm --prefix frontend run test:analysis-ui` runs native fixture tests for the
one-action workflow, lazy graph, filters, keyboard/compact layout, partial failure,
stale-response races and exports. Fixture evidence is explicitly marked as mocked.
`npm run test:phase3 -- --sandbox <UUID>` verifies the real running FUXA workflow.
The phase-specific data records and backend validations remain separate.
