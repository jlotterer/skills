# Severity and confidence rubric

Severity answers "how much does this matter." Confidence answers "how sure am I." They are independent — never lower severity because the evidence is thin; rate the severity the finding would have if true, and let confidence say how sure you are.

## 1. Severity — impact first, then likelihood

### Critical — exploitable or breaking today, tenant-scale
- Secrets, tokens, or keys in source, `serve.json`, or property pane defaults.
- XSS via content any contributor can influence.
- Over-broad tenant-level API permission actually granted and unused (e.g., `Sites.FullControl.All`, `Directory.ReadWrite.All`).
- `requiresCustomScript: true`.
- Source cannot be built with a supported pairing and the deployed package is the only copy — effectively unrecoverable.
- Known-vulnerable dependency with a working browser-context exploit path.

### High — serious risk or near-certain future failure
- Unsupported SPFx version or EOL Node.
- Tenant-wide deployment where site-scoped would do.
- Permissions requested but unused, or broader than needed (grant status unknown or not yet granted).
- No lock file, or lock file inconsistent with `package.json`.
- Raw `fetch()` bypassing SPFx clients; hand-rolled auth.
- PII in `localStorage` or `console`.
- Third-party runtime scripts from external CDNs.
- Silent failure paths (blank web part, no message).
- Writes without error handling.
- Hardcoded tenant or site URLs.

### Medium — maintenance pain, degraded experience, or moderate risk
- No build docs, no pipeline, no `engines`/`.nvmrc`.
- Version drift across `package.json` / `package-solution.json` / manifest.
- Missing loading/error/empty states; hardcoded UI strings.
- Whole-library Fluent imports; oversized bundle; N+1 queries.
- Queries that will hit the list view threshold as data grows.
- Hardcoded list names or GUIDs (site-relative).
- Business logic in the web part class; no service layer.
- Missing error boundaries; state updates after unmount.
- No tests where the logic warrants them.
- Theme not respected.
- Accessibility gaps in custom components.
- Pervasive `any`; ESLint disabled wholesale.

### Low — quality and consistency
- Naming inconsistency, dead code, commented-out blocks, scaffold leftovers.
- Missing memoization of minor impact.
- Minor accessibility gaps (unlabeled decorative icons).
- Placeholder text in manifests.
- `console.log` noise without sensitive data.
- Mixed class/function component styles.

### Informational — observations, not defects
- Versions confirmed current; patterns worth keeping.
- Design choices you'd question but can't call wrong without more context.
- Upgrade path suggestions.

## 2. Context modifiers (from `context.md`)

Apply after the base rating. Move at most one level. The level definitions above bound the move: a High future-failure finding does not become Critical just because the solution is important — Critical is reserved for exploitable-today or unrecoverable. Record the extra pressure in the risk field instead.

- **Up one:** business-critical, or large user count, or single owner with no backup.
- **Up one:** tenant app catalog deployment — security and operability findings only.
- **Down one:** not yet deployed, or single-site pilot — never below Medium for a Critical-base security finding.
- **Never down:** secrets in source, `requiresCustomScript`, unsupported versions.

If `context.md` is missing, apply no modifiers and note that in the report; for permissions and security, assume tenant-wide.

## 3. Confidence — by evidence type

### High
Directly observed in a file you read, or in a Tier 2 output: the line is quoted; the manifest value is quoted; `05-audit.json` names the CVE; `stats/` shows the size.

### Medium
Strong inference from source, or Tier 2 evidence needing interpretation: bundle bloat inferred from import paths without stats; a vulnerability inferred from a dependency version without audit output; a threshold risk without seeing the actual list size; compatibility verified against Microsoft's table but the exact minor version isn't listed.

### Low
Plausible but unverified: runtime behavior you can't observe; version compatibility you couldn't look up; anything resting on `context.md` being accurate; anything beyond the manifests in a `.sppkg`-only review.

## 4. Tie rules

- Severity and confidence are independent. A Critical/Low finding is legitimate: "if this is what I think it is, it's critical — verify it."
- Every Low-confidence finding includes a one-line "how to verify" in its recommendation.
- Tier 1 caps Performance and dependency-vulnerability findings at Medium confidence. State this cap in the input manifest.
- Top 10 ordering: severity, then confidence, then breadth (number of locations). Critical/Low outranks High/High.
- Repeated instances of one pattern become one finding with multiple locations, not many Low findings that bury the important ones.

## 5. Calibration examples

Reread these when a rating feels uncertain. Each shows the same observation rated differently along one axis.

### Example 1 — Who controls the input (XSS)
Observation: `InventoryList.tsx:118` renders `<div dangerouslySetInnerHTML={{ __html: item.Description }} />`; `Description` is a rich-text field on the Inventory list.
- List editable by all site members (confirmed via `context.md` or `elements.xml`) → **Critical / High.** Any member can inject script that runs as every viewer.
- Editors unknown → **High / Medium.** Exploit path exists; exposure unverified. How to verify: check the list's permissions in the target site.
- Only site owners can edit, confirmed → **Medium / High.** The injector already has owner rights. Fix unchanged: sanitize (DOMPurify) or render as text.

Severity moves with who controls the input; confidence moves with whether that control is verified.

### Example 2 — Modifiers are bounded (hardcoded URL)
Observation: `DataService.ts:14` — `const siteUrl = "https://contoso.sharepoint.com/sites/Finance";` used for all SPHttpClient calls.
- Base → **High / High.** Breaks on any other environment or migration; the line is unambiguous.
- `context.md`: not yet deployed, testing on one site → **Medium / High.** Down one; nobody has hit the failure yet.
- `context.md`: tenant app catalog, ~2,000 users, business-critical, single owner → stays **High / High.** "Up one" would reach Critical, but this is a future-failure finding, not exploitable-today. Record the pressure in the risk field.

### Example 3 — Requested vs granted (permissions)
Observation: `package-solution.json` requests Graph `Sites.Read.All`. Code search finds only site-relative SPHttpClient calls; no MSGraphClient usage.
- `context.md` confirms tenant deployment and admin approval → **Critical / Medium.** A tenant-wide unused grant that every other SPFx solution can exercise. "Unused" is High-confidence (code search); "granted" rests on `context.md` (Medium). How to verify: API access page in the SharePoint admin center.
- Not deployed, or grant status unknown → **High / High.** The request is in the manifest and unused; directly observed.
- Code does use MSGraphClient for `/sites/{id}/lists` on the current site only → **High / High**, different recommendation: scope to `Sites.Selected` or use SPHttpClient.

### Example 4 — Evidence tier can raise or lower (bundle size)
Observation: `Dashboard.tsx:3` — `import { DetailsList, Panel, Dropdown } from "@fluentui/react";` (whole-library path).
- Tier 2, `stats/` shows the bundle at 2.4 MB with Fluent not externalized → **Medium / High.** Measured.
- Tier 1, no stats → **Medium / Medium.** Strongly implied, not measured; the Tier 1 cap applies. How to verify: `gulp bundle --ship`, inspect `temp/stats/`.
- Tier 2, Fluent is listed under `externals` in `config.json` and the bundle is 180 KB → **Low / High.** A consistency nit, not a performance problem. Recommend path imports for forward compatibility.

A suspicious pattern can be downgraded by evidence, not only confirmed.

### Example 5 — Verification guardrail (version compatibility)
Observation: `package.json` pins `@microsoft/sp-core-library` 1.16.x; `00-environment.txt` reports Node 18.
- Lookup performed; Microsoft's table shows Node 18 is not supported for 1.16 → **High / High**, with source URL and date in the Version currency block.
- Lookup could not be performed → **High / Low**, evidence states "unverified," recommendation includes "verify at [compatibility table URL]." Do not fill from memory, and do not infer support from a successful build.
