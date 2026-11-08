# Phase 3 advisory mapping and prerequisite review

Reviewed 5 December 2026 against the bundled public vendor snapshot. The live
public advisory response was checked again and was unchanged (29 advisories).
This is a source review, not exploit execution or third-party certification.

## The eight package mappings

Each override applies only to one named advisory whose complete content hash still
matches the reviewed snapshot. No blanket mapping of empty packages is used.

| Advisory | Original package field | Source-backed mapping reason |
| --- | --- | --- |
| [GHSA-f8wq-2vj9-59jq](https://github.com/frangoteam/FUXA/security/advisories/GHSA-f8wq-2vj9-59jq) | GET /api/daq | The vendor description explicitly identifies the FUXA DAQ handler; the package field names its API route rather than a separate package. |
| [GHSA-cqww-jqx5-p32v](https://github.com/frangoteam/FUXA/security/advisories/GHSA-cqww-jqx5-p32v) | (empty) | The description locates the role-deletion and permission logic in FUXA server user-management modules. |
| [GHSA-8gwj-g6fx-96jr](https://github.com/frangoteam/FUXA/security/advisories/GHSA-8gwj-g6fx-96jr) | (empty) | The description identifies FUXA server/main.js and its static-resource routes. |
| [GHSA-rh5p-m38p-2w75](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rh5p-m38p-2w75) | (empty) | The description explicitly identifies FUXA metadata-oriented Socket.IO read events. |
| [GHSA-wrg6-49wh-46pw](https://github.com/frangoteam/FUXA/security/advisories/GHSA-wrg6-49wh-46pw) | (empty) | The description identifies the FUXA WebAPI Socket.IO event and its server-side request implementation. |
| [GHSA-rg7m-xwqc-mjw6](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rg7m-xwqc-mjw6) | (empty) | The description explicitly identifies FUXA JWT refresh and heartbeat lifecycle logic. |
| [GHSA-p69w-mmfv-xrfj](https://github.com/frangoteam/FUXA/security/advisories/GHSA-p69w-mmfv-xrfj) | (empty) | The description identifies FUXA authentication routing and its embedded Node-RED integration; this is an application advisory, not a generic Node-RED package mapping. |
| [GHSA-vwcg-c828-9822](https://github.com/frangoteam/FUXA/security/advisories/GHSA-vwcg-c828-9822) | (empty) | The description explicitly identifies FUXA heartbeat refresh authentication logic. |

## What the prerequisite statuses mean

All 29 advisories have reviewed deployment/access prerequisites below. Those
requirements are not claimed to hold in the deployed application. The knowledge
builder reads saved discovery and local sources; it does not fetch settings or
credentials, mutate configuration, test authentication bypasses or execute advisory
examples. Generic HTTP reachability cannot establish access to a particular protected
endpoint, an actor position, password reuse, a feature setting or authorization.

For an excluded version the prerequisites are shown as **not evaluated: version
excluded**. For a candidate or uncertain version they remain **unknown** until
separately verified. Reviewing a requirement and satisfying it are different things.

The current 1.3.6-3032 sample is excluded by 28 reported affected-version conditions.
One advisory stays uncertain because its source disagrees about affected versions.
None of these results is a confirmed vulnerability or a clean bill of health.

## Source conflicts and evidence limits

- **GHSA-p69w-mmfv-xrfj:** structured metadata names v1.2.11, but the description
  names 1.3.0-2706. Its FUXA/Node-RED product mapping is resolved. Version
  applicability remains unknown pending publisher clarification; no affected range
  is silently invented or preferred.
- **GHSA-8gwj-g6fx-96jr:** affected metadata is <1.3.2, while the patched threshold
  is >=1.3.3. We preserve both statements; patch metadata is not used to declare the
  intervening release safe.
- **GHSA-cqww-jqx5-p32v:** the source states its proof of concept did not execute
  successfully. We retain that limitation and do not convert code-review evidence
  into a tested vulnerability claim.

## Reviewed requirements by advisory

### GHSA-6jmq-9p92-9r5x

[FUXA: Node-RED flows can bypass the unsafe modules restriction](https://github.com/frangoteam/FUXA/security/advisories/GHSA-6jmq-9p92-9r5x)

- Node-RED integration is enabled.
- A valid non-administrator account is available.
- Node-RED editor and flow-deployment interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `d776b53b73f470abac3f3153ce88e30ee293a14806a5a0258ac86f9dfd6a035e`.

### GHSA-w872-7vc8-p4x3

[POST /api/signin does not bind the attempt to a username (password-reuse privilege escalation)](https://github.com/frangoteam/FUXA/security/advisories/GHSA-w872-7vc8-p4x3)

- A low-privilege account is available.
- That account shares its password with the first user record.
- The affected sign-in interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `f78cee820a7ca7a335d8200851394b7eb6b7eca67b863ed522ddf46cd8b9f473`.

### GHSA-grrr-5wwq-jq58

[Unauthenticated exposure of DAQ-store credentials via GET /api/settings](https://github.com/frangoteam/FUXA/security/advisories/GHSA-grrr-5wwq-jq58)

- Application security is enabled.
- DAQ-store configurationString contains credentials or other secrets.
- The settings interface is reachable by an untrusted caller.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `1644089115a05390604cd98c5698ae188fc5d1dd3e764aad47d606bb46132920`.

### GHSA-f8wq-2vj9-59jq

[Unbounded Loop in DAQ API Enables Denial of Service](https://github.com/frangoteam/FUXA/security/advisories/GHSA-f8wq-2vj9-59jq)

- The DAQ query interface is reachable.
- The deployment processes caller-supplied DAQ tag identifiers.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `99fa545e5946f9078a313c927b232b7e877e3af06dff66ed447893b41eb60163`.

### GHSA-pmp3-h22v-22vv

[Username Enumeration via Authentication Response Discrepancy on /api/signin](https://github.com/frangoteam/FUXA/security/advisories/GHSA-pmp3-h22v-22vv)

- The sign-in interface is reachable.
- Account-existence information is meaningful in this deployment.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `085b8f52965d3d5752a819841c02a15c3f73afd38e3e0077c4c5f79e8ab63e55`.

### GHSA-f2c8-x9gv-37m8

[FUXA API Rate Limiting Middleware Is Registered After API Routers](https://github.com/frangoteam/FUXA/security/advisories/GHSA-f2c8-x9gv-37m8)

- The affected API routes are reachable.
- The deployment relies on the application rate limiter for those routes.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `c74974c9d3484ca90e790b2a0e84067de0576fec2afb05b1a8066c6e58bfb1d7`.

### GHSA-5h5x-9h7x-23f4

[Unauthenticated guest JWT bypasses Node-RED secure-mode authorization gate (Remote Script Execution)](https://github.com/frangoteam/FUXA/security/advisories/GHSA-5h5x-9h7x-23f4)

- Node-RED integration is enabled.
- Application security is enabled.
- Node-RED authentication mode is secure.
- The Node-RED administration interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `e50e2c358af0f86e4b8b340509938cd179835a3630b0f12e4fe33ca89b872972`.

### GHSA-cqww-jqx5-p32v

[Business Logic Flaw: Role Deletion Without User Assignment Cleanup](https://github.com/frangoteam/FUXA/security/advisories/GHSA-cqww-jqx5-p32v)

- Role-based access control is in use.
- An administrator has deleted a role previously assigned to a user.
- A permission policy still references that deleted role.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Evidence limitation: The source states its proof of concept did not run successfully. The review maps the documented code-level issue; it does not upgrade that claim to a tested finding.

Review binding: `8151d81dc9346bfc4fba8f71c929740169fb72743e8c7f1123eb8212f24c4247`.

### GHSA-8gwj-g6fx-96jr

[Static File Routes Expose User Data and Webcam Snapshots Without Authentication](https://github.com/frangoteam/FUXA/security/advisories/GHSA-8gwj-g6fx-96jr)

- The static-resource routes are reachable.
- Sensitive files or snapshots exist in the served directories.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Version note: The affected range is <1.3.2 while patched metadata says >=1.3.3. The intervening release is not inferred to be safe from patch metadata.

Review binding: `679f30f798a0b394a0fe7c421bb3e2ff2b78d6ef2d3e798ac46f8f0f88f680bf`.

### GHSA-rh5p-m38p-2w75

[Unauthenticated Socket.IO read events](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rh5p-m38p-2w75)

- Application security is enabled.
- Metadata-oriented Socket.IO read events are reachable by guest or non-admin users.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `d5a1addfab8d01f192d88b752418c8572c3714b1ee4be46f5d9ef0b6ec366fbe`.

### GHSA-wrg6-49wh-46pw

[SSRF hardening for `device-webapi-request`](https://github.com/frangoteam/FUXA/security/advisories/GHSA-wrg6-49wh-46pw)

- Application security is enabled.
- An authenticated non-admin account is available.
- The WebAPI Socket.IO request interface is reachable.
- FUXA can reach the server-side HTTP destination relevant to the claimed impact.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `a68e5fc177e351bf25c29b05e6a898d1311aa297bbcfca890034685ab623a302`.

### GHSA-rg7m-xwqc-mjw6

[JWT lifecycle flaws allow deleted or demoted users to retain privileged sessions](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rg7m-xwqc-mjw6)

- Application security is enabled.
- A previously issued privileged token or refresh cookie is available.
- The associated account was deleted, disabled or demoted.
- The refresh or heartbeat interface remains reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `4f072f4bf00c17b6c98336078e88052e4e5afde7a5a551a7130ecdb2cf388fbd`.

### GHSA-8ghr-w65f-j3qr

[Scheduler API missing admin check enables operator-to-admin escalation via scheduled device actions](https://github.com/frangoteam/FUXA/security/advisories/GHSA-8ghr-w65f-j3qr)

- An authenticated non-admin account is available.
- The scheduler modification interface is reachable.
- Configured scheduled device actions or scripts exist for the claimed consequence.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `c0cd02d1649b92e016e31a9b1a14fe37d0e96e821e7b16155eaf10e19b831bf7`.

### GHSA-h9fj-c2qr-76g2

[SQL injection in TDengine DAQ connector via backslash bypass of escapeTdString](https://github.com/frangoteam/FUXA/security/advisories/GHSA-h9fj-c2qr-76g2)

- TDengine is configured as the DAQ backend.
- Historical DAQ data exists in TDengine.
- The DAQ query interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `f3cfd1a9030258c280506d3274bdb051e9cb1116caab5c112435e581076f2c52`.

### GHSA-w86f-rf9w-h3x6

[Unauthenticated SSRF via Socket.IO DEVICE_WEBAPI_REQUEST and DEVICE_PROPERTY with response reading](https://github.com/frangoteam/FUXA/security/advisories/GHSA-w86f-rf9w-h3x6)

- The relevant WebAPI or device-property Socket.IO events are reachable.
- FUXA can reach the downstream HTTP, OPC UA or ODBC destination relevant to the claimed impact.
- Any credentials required by the downstream ODBC destination are available to the actor.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `d80299b3b562b50b798773b8b0ebdab4795bb7353a403757fba63a5ad5c5dde3`.

### GHSA-r9g5-7q8j-958c

[Guest and invalid-token access to protected read APIs in secure mode in FUXA 1.3.0-2773](https://github.com/frangoteam/FUXA/security/advisories/GHSA-r9g5-7q8j-958c)

- Application security is enabled.
- Protected project, alarm or scheduler read interfaces are reachable.
- Sensitive configuration exists in the corresponding resources.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `056fe3990202ea06a312ad194052611ff3817bffe1327b9802238d7b7e37c5ca`.

### GHSA-q3w6-q3hc-c5x6

[Unauthenticated Project Data Disclosure Exposes Server-Side Scripts and Device Configurations](https://github.com/frangoteam/FUXA/security/advisories/GHSA-q3w6-q3hc-c5x6)

- Application security is enabled.
- The project-read interface is reachable by a guest-context caller.
- The project contains sensitive scripts, device settings or alarm definitions.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `3316ca3fd37b852fe186ea6ac49ff9173bd6453aae512b2a35944fb65f7472d3`.

### GHSA-rg3m-cfq7-g6h6

[Unauthenticated Remote Code Execution via Script Test Mode Authorization Bypass](https://github.com/frangoteam/FUXA/security/advisories/GHSA-rg3m-cfq7-g6h6)

- Application security is enabled.
- An existing server-side script is accessible without restrictive permissions.
- The actor knows the required script identity.
- The script test-mode interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `0862d45b3673643ec658dc5aa7fc419eb444d9bc6625eb8f868ca6c51b0401ea`.

### GHSA-fwcm-rqvw-j3p7

[Unauthenticated arbitrary tag value disclosure via /api/getTagValue](https://github.com/frangoteam/FUXA/security/advisories/GHSA-fwcm-rqvw-j3p7)

- The tag-value read interface is reachable.
- Relevant tag identifiers are known.
- The supplied script reference is absent or does not name an existing script.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `5977f6a92b05d0080dfa5a362a8ce0ff98bc1dc54dc7eaf1acc493f096523cd0`.

### GHSA-p69w-mmfv-xrfj

[Pre-auth RCE via Path Manipulation & Configuration Injection](https://github.com/frangoteam/FUXA/security/advisories/GHSA-p69w-mmfv-xrfj)

- Node-RED integration is enabled.
- The Node-RED administration interface is reachable.
- Command-capable or privileged Node-RED functionality exists for the claimed execution consequence.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Version note: Structured affected-version metadata names v1.2.11, while the description names FUXA 1.3.0-2706. Both are retained; affected-version applicability requires publisher clarification.

Review binding: `23550b6bc4625b312a8520ef18d9808ca835c703861e387f95a865bf96fff972`.

### GHSA-c8m8-3jcr-6rj5

[Hardcoded fallback JWT signing secret](https://github.com/frangoteam/FUXA/security/advisories/GHSA-c8m8-3jcr-6rj5)

- Application authentication is enabled.
- A deployment-specific JWT secret was not configured.
- The authentication/token interfaces are reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `1e5cef499859346bbc52155925a6ad4dc93fe76f037b74c53690ed7c0f983da9`.

### GHSA-68m5-5w2h-h837

[Path Traversal Sanitization Bypass](https://github.com/frangoteam/FUXA/security/advisories/GHSA-68m5-5w2h-h837)

- An authenticated administrator account is available.
- Affected file-management interfaces are reachable.
- The service account can write the target location.
- Modified executable files are subsequently loaded for the claimed execution consequence.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `23fc2968db6b07cab3a8fa6d8bb4c0e98724df5902af64f14b2832f1eaa938cd`.

### GHSA-c869-jx4c-q5fc

[FUXA Unauthenticated Remote Arbitrary Scheduler Write](https://github.com/frangoteam/FUXA/security/advisories/GHSA-c869-jx4c-q5fc)

- The scheduler modification interface is reachable.
- Configured device actions or scripts exist for the claimed downstream consequence.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `c24beddfd465359e6409e341abf61397fec7da26ecb896276a7c09bd4eef16f3`.

### GHSA-ggxw-g3cp-mgf8

[FUXA Unauthenticated Remote Arbitrary Device Tag Write](https://github.com/frangoteam/FUXA/security/advisories/GHSA-ggxw-g3cp-mgf8)

- The device-tag Socket.IO write interface is reachable.
- A relevant device/tag or driver is configured.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `1f16c1b8ccac41f8e3a7d7cacf40186884109f9bede6cbc76a22c9f0329a0922`.

### GHSA-88qh-cphv-996c

[FUXA Unauthenticated Remote Code Execution via Arbitrary File Write in Upload API](https://github.com/frangoteam/FUXA/security/advisories/GHSA-88qh-cphv-996c)

- The upload interface is reachable.
- The service account can write the relevant target files.
- Modified application files are subsequently loaded for the claimed execution consequence.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `ff384d68667c7b30d3659c66ec7a2300917cc16f49b9a10e0f12215e5c6c4ee1`.

### GHSA-32cc-x95p-fxcg

[FUXA Unauthenticated Remote Code Execution via Hardcoded JWT Secret in Default Configuration](https://github.com/frangoteam/FUXA/security/advisories/GHSA-32cc-x95p-fxcg)

- Application authentication is enabled.
- A deployment-specific JWT secret was not configured.
- The affected token and administration interfaces are reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `2bb0bdc570862f85a66066b86e3645051e3b2fd25ab18912167a1abf93495b22`.

### GHSA-v4p5-w6r3-2x4f

[FUXA Unauthenticated Remote Code Execution in Node-RED Integration](https://github.com/frangoteam/FUXA/security/advisories/GHSA-v4p5-w6r3-2x4f)

- Node-RED integration is enabled.
- The Node-RED deployment interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `5194c6f91f5a7e816ce5b3e6012e7a6f51c726dd7aa430d898dd0c372b98504b`.

### GHSA-c5gq-4h56-4mmx

[FUXA Unauthenticated Exposure of Plaintext Database Credentials](https://github.com/frangoteam/FUXA/security/advisories/GHSA-c5gq-4h56-4mmx)

- The settings interface is reachable.
- Administrative database credentials are present in the returned configuration.
- The database is reachable and accepts those credentials for any claimed downstream impact.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `637ee982ac0cf36aa454bf8087e418ae61f930521cb8ea34f27e443c7d1d98bc`.

### GHSA-vwcg-c828-9822

[FUXA Unauthenticated Remote Code Execution via Heartbeat Refresh API](https://github.com/frangoteam/FUXA/security/advisories/GHSA-vwcg-c828-9822)

- Application authentication is enabled.
- The heartbeat/token refresh interface is reachable.
- The actor has the network position and access required by the advisory; lab reachability alone does not establish this.

Review binding: `9d92ed97f2322119130ebda28cf00704b27cef8339f9cb3f2f674006e497199b`.

## Refresh, tests and phase boundary

The runtime validates review records and hashes. A changed or missing advisory
review loses its override; review coverage is shown and incomplete review marks
context outdated. Review file content also contributes to the catalog hash, so
earlier contexts must be rebuilt. Vendor source refresh does not auto-approve new
reviews. Existing legacy contexts remain readable.

The test matrix covers all 29 advisories at affected or ambiguous versions,
current-release exclusions, unrelated software, changed source content, invalid
review records and version conflicts. The native test covers source/prerequisite
display, JSON export and unchanged Phase 2 facts. AI planning and execution remain
separate; no planning modules were changed.
