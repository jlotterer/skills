# Report template

`OUTPUT_CONTRACT.md` (shared across review types) governs output file names, the findings CSV columns, and any conventions it states. Where it exists, it wins over this file on those points. This file covers what's specific to the SPFx review: field conventions, the category list, and the report sections.

## Field conventions

| Field | Convention |
|---|---|
| **ID** | `SPFX-<CAT>-NNN`, numbered within category, e.g. `SPFX-SEC-001`. Category codes: INV, TOOL, MAN, ARCH, REACT, STATE, DATA, PERM, SEC, PP, PERF, UX, A11Y, ERR, CQ, TEST, OPS, GOV. |
| **Severity** | Critical / High / Medium / Low / Informational, per `rubric.md`. |
| **Category** | One of: Inventory, Tooling, Manifest, Architecture, React, State, Data, Permissions, Security, PropertyPane, Performance, UX, Accessibility, ErrorHandling, CodeQuality, Testing, Operability, Governance. |
| **Location** | Repo-relative path with line range: `src/webparts/inventory/components/InventoryList.tsx:42-58`. For config/manifest values, a JSON path: `config/package-solution.json → solution.skipFeatureDeployment`. Pattern findings list every location, one per line. |
| **Evidence** | The quoted line(s), or the value from a Tier 2 file with the filename: `05-audit.json: lodash 4.17.15, GHSA-…`. At Tier 1, write "inferred from source" wherever that's the case. |
| **Issue** | What is wrong, in one or two sentences a citizen developer can follow. |
| **Risk** | What happens if it isn't fixed, and to whom. Record context pressure here when a modifier was capped (rubric §2). |
| **Recommendation** | What to do. For Low-confidence findings, start with "Verify: …" and say how. |
| **Suggested fix** | A before/after code snippet, or the exact JSON change. Never just "sanitize the input" — show it. |
| **Confidence** | High / Medium / Low, per `rubric.md` §3. |

## Report sections, in order

### 1. Executive summary
Three to six sentences. Include: what the solution is and where it runs; the tier the review ran at; the count of findings by severity; the single biggest concern; and one of four overall recommendations — **fit for tenant deployment**, **fit with fixes** (list which findings gate it), **not fit**, or **rebuild recommended**.

### 2. Input manifest
Table of every canonical file from `input-gathering.md`: found / missing / not applicable, with a note where useful (e.g., "01-install.log: `npm install` used, no lock file"). Below the table, one line stating the tier and any confidence caps that result from missing inputs.

### 3. Solution inventory
Blocks, each a short table or list:
- **Components** — name, type, ID, alias, version, supportedHosts.
- **Deployment settings** — scope, skipFeatureDeployment, isDomainIsolated, requiresCustomScript, includeClientSideAssets, CDN.
- **Version currency** — SPFx, Node declared, Node actual, React, TypeScript, Fluent UI, PnPjs; each with status (supported / unsupported / EOL / unverified), source URL, date checked.
- **Permissions requested vs used** — each `webApiPermissionRequests` entry; where in code it's exercised (file:line) or "not found"; least-privilege alternative if one exists.
- **Data sources** — each list/library/endpoint; how referenced (hardcoded / property / discovered); read or write.
- **Dependencies** — direct dependencies with versions; audit/outdated flags if Tier 2, otherwise "not checked".
- **Bundle metrics** — per-component size and externals from `stats/`, or "not measured (Tier 1)".
- **Provisioned assets** — anything in `sharepoint/assets/`, or "none".

### 4. Findings
Grouped by severity (Critical first), then by category. Each finding uses every field above.

### 5. Top 10 recommended improvements
Ordered by severity, then confidence, then breadth. Each entry: ID, one-line summary, why it's in the top 10. Fewer than ten is fine when there aren't ten worth listing.

### 6. Upgrade and migration notes
Short. What bringing versions current would involve, and anything in the code that makes it harder: deprecated SPFx APIs, Fluent v8 patterns that block v9, old PnPjs syntax, Node major jumps. These are not findings; they're a path.

### 7. Handoff to Documentation review
Bullet list of things this review observed that a documentation review should verify. Typical entries: "build.md exists — verify it matches the steps that actually work"; "no pipeline definition — confirm the deployment process is written down"; "single owner per context.md — confirm a backup is named"; "site-level permission assumptions (see SPFX-PERM-002) — confirm they're documented for site owners".

## CSV
Per `OUTPUT_CONTRACT.md`. If it isn't available, one row per finding with the ten fields above as columns, in that order; multi-location findings put locations in one cell separated by `; `.
