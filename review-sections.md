# Review sections

Work through these in order. Each heading gives the Category value for findings raised under it. The bullets are what to examine, not a script — when a bullet doesn't apply to this solution, move on; when something matters that isn't listed, raise it anyway under the closest category.

Contents: 1 Inventory · 2 Tooling · 3 Manifest · 4 Architecture · 5 React · 6 State · 7 Data · 8 Permissions · 9 Security · 10 PropertyPane · 11 Performance · 12 UX · 13 Accessibility · 14 ErrorHandling · 15 CodeQuality · 16 Testing · 17 Operability · 18 Governance

---

## 1. Inventory

Not a defect-hunting section; it feeds the report's inventory blocks. Capture:

- Components: name, type (web part / extension / ACE / library), ID, alias, version, `supportedHosts`.
- Deployment settings from `package-solution.json`: `skipFeatureDeployment`, `isDomainIsolated`, `requiresCustomScript`, `includeClientSideAssets`, CDN settings in `write-manifests.json`.
- Versions: SPFx, Node (declared and actual), React, TypeScript, Fluent UI, PnPjs.
- `webApiPermissionRequests` — and for each, where the code exercises it.
- Data sources: lists, libraries, Graph endpoints, external APIs; how each is referenced (hardcoded / property / discovered at runtime); read or write.
- Direct dependencies; flagged items from `05-audit.json` and `06-outdated.json` if present.
- Per-component bundle size and externals from `stats/` if present.
- Anything under `sharepoint/assets/`.

If only a `.sppkg` is available, this section and sections 3, 8, and 18 are most of what you can do.

## 2. Tooling

Project hygiene and reproducibility.

- SPFx currency: how far behind, and whether known upgrade blockers exist for the jump.
- Declared Node version present (`.nvmrc`, `.node-version`, or `engines`) and consistent with the SPFx version.
- `tsconfig.json`: `strict` (or at least `noImplicitAny`, `strictNullChecks`) on; `skipLibCheck` not used to hide real errors.
- ESLint config present and not gutted (a config that disables most rules is a finding; check for `// eslint-disable` blanket comments too).
- `config/config.json`: bundles sensible, `externals` used for large shared libraries, no localhost or personal-machine paths.
- `serve.json`: `initialPage` pointing at a real tenant is fine; hardcoded credentials or tokens are not.
- `package-solution.json`: version bumped from 1.0.0.0 if the solution has shipped; real `name`, `title`, `description`; `developer` block filled in.
- `.gitignore` covers `node_modules/`, `lib/`, `temp/`, `dist/`, `release/`; `sharepoint/solution/` excluded unless the team intentionally commits packages.
- Build artifacts committed (`temp/`, `lib/`, stray `.sppkg` files) — don't delete, just report.
- Lock file present, matches the package manager in use, and consistent with `package.json` (Tier 2: `01-install.log` shows whether `npm ci` succeeded).
- Tier 2: warnings in `02-build.log` and `03-bundle.log`; treat deprecation warnings as upgrade-path notes.

## 3. Manifest

Each `*.manifest.json` and the deployment model.

- `supportedHosts` matches where `context.md` says it runs. A web part deployed to Teams without `TeamsTab`/`TeamsPersonalApp` listed, or listing hosts it was never tested in, is a finding.
- `preconfiguredEntries`: `group`/`groupId` not left as the scaffold "Other"/"Advanced" default unless intentional; `title`/`description` real; `properties` defaults sane; `iconImageUrl` not the scaffold placeholder.
- `version` aligned with `package-solution.json` and `package.json`.
- Tenant-wide deployment (`skipFeatureDeployment: true`) justified by `context.md`; if it's used on one site, site-scoped is the safer default.
- `isDomainIsolated: true` when the solution calls APIs with elevated permissions and could reasonably be isolated; understand the trade-offs (no page context sharing, iframe).
- `requiresCustomScript: false` — anything else is Critical.
- Feature XML under `sharepoint/assets/` referenced from `features` in `package-solution.json`; list instances and fields declared there actually match what the code expects.

## 4. Architecture

How the web part class and the React tree relate.

- The `BaseClientSideWebPart` subclass is thin: reads properties, sets up services/clients in `onInit`, passes props to a React root in `render`, disposes in `onDispose`. Business logic and data access in the web part class is a finding.
- `onInit` returns a Promise when it does async work; `render` is not async and doesn't fetch data directly.
- The React root is created once (or `ReactDom.render` is called with the same container), not re-created on every `render`; `onDispose` unmounts.
- Components receive what they need (a service instance, a site URL, a client) rather than the whole `WebPartContext`. Passing the full context couples every component to SPFx and blocks testing.
- A service layer (`services/`, or similar) separates data access from UI, ideally behind an interface so it can be mocked.
- Folder structure is navigable; components are single-purpose; files over a few hundred lines are worth a Low finding on maintainability.

## 5. React

Correctness and idiom within components.

- Hooks: dependency arrays complete; effects clean up subscriptions/timers/abort controllers; no `async` function passed directly to `useEffect`; no state updates after unmount.
- Component granularity: a single component doing fetch + transform + render for the whole feature is a maintainability finding.
- Prop drilling more than two or three levels where a context would be cleaner.
- Stable `key` props on lists (not array index when items reorder).
- Controlled vs uncontrolled inputs used consistently.
- Memoization (`useMemo`, `useCallback`, `React.memo`) where re-renders are expensive; absence in simple components is not a finding.
- At least one error boundary around the root or major sections.
- Mixed class and function components: flag once, as a consistency finding.

## 6. State

Where state lives and whether it leaks.

- Local vs shared vs derived state; duplicated state that can drift; stored values that should be computed.
- Loading, error, and empty states modeled explicitly, not inferred from `data === null`.
- Caching: memory, `sessionStorage`, `localStorage` — what's cached, for how long, and how it's invalidated. Stale cache after a list change is a common citizen-dev bug.
- Anything persisted in web part properties is readable by anyone who can view the page — flag user data, tokens, or internal IDs stored there.

## 7. Data

How the solution talks to SharePoint, Graph, and external APIs.

- Client choice appropriate and consistent: `SPHttpClient` for SharePoint REST, `MSGraphClientV3` for Graph, `AadHttpClient` for custom AAD-secured APIs, PnPjs where the team has adopted it. Mixing raw `fetch()` with SPFx clients loses auth handling and telemetry.
- Hardcoded tenant URLs, site URLs, list titles, list GUIDs, field internal names, user emails. Tenant/site URLs are High; site-relative list names are Medium; put the rest at Low unless they'll break.
- Query shape: `$select`, `$expand`, `$top`, paging via `@odata.nextLink`; queries without `$top` or filtering on non-indexed columns will hit the 5,000-item list view threshold as data grows.
- Batching for multiple related requests.
- Throttling: 429/503 handling with `Retry-After`; no tight retry loops.
- Requests cancelled or ignored on unmount (`AbortController` or a mounted flag).
- Errors caught at the service boundary and surfaced to the UI; swallowed errors (`catch (e) {}`) are a finding.
- Write operations: concurrency (ETags), validation before write, and error handling so a failed write doesn't leave the UI claiming success.

## 8. Permissions

What the solution asks for and what it uses.

- Every `webApiPermissionRequests` entry traced to code that uses it. Unused requests are High (Critical if `context.md` says they've been granted at tenant level).
- Scope is least-privilege: `Sites.Selected` over `Sites.Read.All`; `User.ReadBasic.All` over `User.Read.All`; nothing with `.ReadWrite.` or `.FullControl.` unless writes are clearly required.
- Explain in the finding that tenant-level grants are shared by all SPFx solutions in the tenant — a broad grant here is exploitable by any other package.
- No attempts to elevate: app-only tokens, hardcoded service credentials, or "run as" patterns. Anything needing elevation belongs in an Azure Function, Power Automate, or another server-side component.
- Site-level permission assumptions (which SharePoint groups need what) identified so the Documentation review can confirm they're written down.

## 9. Security

Browser-side risks.

- XSS: `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, template strings injected into the DOM. Rate by who controls the input (see rubric calibration example 1). Recommend sanitizing (DOMPurify) or rendering as text.
- Unescaped user or list data in URLs, OData filters, or CAML queries (injection into queries is a real risk with SharePoint REST).
- Secrets: API keys, client secrets, connection strings, personal access tokens in source, `serve.json`, `.env`, or property pane defaults. Always Critical.
- Third-party scripts loaded at runtime from external CDNs; `eval`; dynamic `<script>` injection; unpinned `externals` in `config.json`.
- PII fetched more broadly than needed, cached in browser storage, or written to `console`.
- Dependencies: Tier 2 `05-audit.json` for known vulnerabilities; Tier 1, flag obviously old versions of high-risk packages at Medium confidence.
- Open redirects and user-controlled URLs in links, iframes, or `window.open`.

## 10. PropertyPane

Configuration surface.

- Validation on text/number fields; sensible defaults; a property change never leaves `render` throwing.
- `disableReactivePropertyChanges` chosen deliberately; reactive updates that trigger a fetch on every keystroke are a Performance finding.
- PnP property controls (`@pnp/spfx-property-controls`) used for list/field pickers rather than free-text list names.
- Property renames: existing web part instances keep old property bags. Look for handling of missing/renamed properties.
- Placeholder (`@pnp/spfx-controls-react` `Placeholder` or equivalent) shown when required properties are unset.
- No sensitive data exposed through the property pane.

## 11. Performance

Bundle and runtime cost.

- Tier 2: per-component bundle size from `stats/`. Anything over roughly 500 KB warrants a look; over 1 MB is a finding unless justified.
- Fluent UI imported from the whole-library path (`from "@fluentui/react"`) rather than component paths; large libraries bundled instead of externalized.
- Duplicate copies of a library (two React versions, two lodash versions) in `07-deps.json` or `stats/`.
- Heavy or rarely used components loaded eagerly where `import()` would defer them.
- API calls on every render; calls inside loops or `.map`; N+1 patterns (fetch list, then fetch each item's details); the same data fetched by multiple components.
- Unnecessary re-renders from unstable props (new object/array literals every render).
- Large lists rendered without virtualization (`DetailsList` handles this; hand-rolled tables usually don't).
- Blocking work in `onInit` that delays first paint of the whole page.

## 12. UX

Fit with the SharePoint/Teams host.

- Fluent UI used, and one major version of it; mixing v8 and v9 is a consistency finding.
- Theme-aware: colors from the theme/semantic slots, not hardcoded hex; behaves in dark mode and on section backgrounds.
- Responsive: usable in a one-third column and on mobile.
- Loading, empty, and error states rendered with usable messages — not a spinner forever, not a blank box.
- Strings in `loc/*.js` with `mystrings.d.ts`; hardcoded UI text is a Medium finding for any solution likely to be reused.
- Dates and numbers formatted for the user's locale.
- Behaves correctly in each host in `supportedHosts` (Teams theming via `context.sdks.microsoftTeams`, full-page layout).

## 13. Accessibility

- Semantic HTML (buttons are `<button>`, not clickable `<div>`s).
- Keyboard navigation for all interactive elements; visible focus; focus moved into and restored from dialogs/panels.
- ARIA labels on icon-only buttons and custom controls; Fluent handles most of this when its components are used as intended.
- Color contrast; information not conveyed by color alone.
- Custom components that replace accessible Fluent equivalents (a hand-rolled dropdown instead of `Dropdown`) are a finding on their own.

## 14. ErrorHandling

- Consistent `try/catch` at service and UI boundaries with a user-facing fallback.
- `console.log` leftovers: Low if harmless, High if they log user data, tokens, or full API responses.
- Use of the SPFx `Log` API or Application Insights for errors; correlation IDs from failed SharePoint/Graph calls surfaced so IT can trace them.
- Silent failure paths: a caught error that leaves the web part blank with no message is a High finding because users will report "it doesn't work" with nothing to go on.

## 15. CodeQuality

- `any` usage, especially on API response shapes; missing interfaces for props/state; non-null assertions (`!`) used to silence the compiler.
- Naming conventions consistent (files, components, interfaces). Don't impose a convention; flag inconsistency.
- Dead code, commented-out blocks, `TODO`/`FIXME`, untouched scaffolding (the default `HelloWorld` component, `escape` import, sample `description` property, placeholder welcome image).
- Magic strings/numbers; duplicated logic across components; mixed async styles (callbacks, `.then`, `await`) in one file.
- Comments that explain why, not restate what.

## 16. Testing

- Jest configured (SPFx scaffolds it); any tests exist; they run at Tier 2.
- Services mocked rather than tests hitting live SharePoint.
- Testability: logic separable from rendering; components that can be rendered without a real `WebPartContext`.
- Evidence of workbench-only testing (no tests, `serve.json` pointing at workbench only) — Medium for anything business-critical.

## 17. Operability

What the code reveals about running and maintaining this solution. Presence checks only; accuracy of documents is the Documentation review's job.

- `README.md`, `build.md` (or equivalent), `CHANGELOG` present at root.
- Pipeline definition present (`.github/workflows/`, `azure-pipelines.yml`, etc.). Absent means deployment is implicitly manual.
- Lock file and declared Node version present (covered in Tooling; cross-reference rather than duplicate the finding).
- `git-log.txt`: a single "initial commit," or commits with no messages, indicate the repo is a backup rather than a working history.
- Committed `.sppkg` version vs `package-solution.json` version — drift means the deployed artifact doesn't match the source.
- Environment separation: hardcoded values that differ between dev/test/prod with no configuration mechanism.
- Provisioning assumptions: lists/columns/content types the code expects, and whether `elements.xml` creates them or someone must do it by hand.
- External dependencies (APIs, connectors) with no failure handling — what breaks when they're down.

## 18. Governance

Tenant-level impact and fit.

- Justification for tenant-wide deployment and each API permission, against what `context.md` says about usage.
- `requiresCustomScript: true` — Critical; almost never justified.
- External calls: data residency and compliance implications of sending list data to third-party endpoints.
- Fit: would list formatting, an out-of-box web part, or a Power App have met the need with less operational burden? Raise as Informational with reasoning; the user may have good reasons.
