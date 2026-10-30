Current update (5 December 2026): Nmap-backed accuracy is now tested on the eight-service petroleum oracle plus independent HTTP/TCP fixtures. See [the current checklist](phase2-checklist.md) and [tool selection and limits](phase2-discovery-tools.md). Results below describe the earlier discovery implementation.

# Phase 2 discovery accuracy

## What the evaluation measures

Discovery is measured against authored expectations that are never fed into the
scanner or used to fill missing results. `scripts/fixtures/phase2-fuxa-truth.json`
records the maintained lab's seven assets, eight industrial zone memberships,
six unique industrial service/port/protocol endpoints, four verified scenario links,
six allowed/disallowed reachability cases and two known package versions.
The expected deployment comes from scenario and application configuration; versions
come from the pinned Pymodbus build and directly inspected prepared FUXA package.
If the maintained software changes, review and update this oracle intentionally.
Do not regenerate it from discovery results to make a failing test pass.

Reported IPs are also checked against independent direct Docker inspect output.
The temporary full workflow stops FUXA, rediscovers it, restarts and resets the lab;
it checks stable logical asset identities, changed runtime identities, preserved
history and unchanged pressure/pump/flow state during discovery.

A second test creates three isolated services separately from the FUXA deployment:

| Fixture | Known behavior | Expected identification |
| --- | --- | --- |
| Versioned HTTP | Server nginx/1.24.0, X-Powered-By Express | Report nginx version and unknown Express version, both as header claims |
| Hidden-version HTTP | FUXA title but no identity/version headers | HTTP endpoint; no FUXA or guessed application version |
| Opaque TCP | Open port 8080, invalid HTTP reply | TCP only; no inferred HTTP product |

The first fixture also reports project version 99.99.99. That version must never
be reported as a software version. Stopping the second fixture must preserve its
inventory record while removing live endpoints. The test network is internal,
with no published host ports, and is removed with its owned containers afterward.

## Metrics

For each completely specified category, precision is correct reported items divided
by all reported items; recall is correct reported items divided by expected items.
Reports include false positives, false negatives, missing and unexpected keys.
Empty/unscored sets do not receive a fabricated 100 percent.

Software scoring is limited to the explicit asset/kind categories in the oracle.
It does not count an unknown or an unscored library as correct. Application versions
and HTTP component versions are not interchangeable. Unknown Express version in
the fixture is a deliberately expected absence, not a successfully identified version.

The fixed lab and three independent fixtures achieved complete agreement in their
scored categories in the recorded runs. Review the JSON metrics and individual
path/version checks for the precise denominators. This is not a statistical estimate
for arbitrary company networks or proof of universal software identification.

## Reproduce

With Docker running and the industrial images already built:

1. `npm test`
2. `npm run test:phase2`
3. `npm run test:phase2:accuracy`

The full workflow creates its own Electron data directory, backend library and
seven-service environment. It does not reset the user's saved demonstration.
The fixture suite uses another internal Docker network and a prebuilt local image,
without downloading a scanner or probing external targets.

Evidence lives in `docs/phase2-evidence/latest.json` and `accuracy-fixtures.json`.
`software-live.json` records a fresh discovery of the installed demonstration.
All are timestamped. No security knowledge, CVE matching or AI reasoning is included.
