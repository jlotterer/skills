---
name: spfx-code-review
description: Perform a thorough, evidence-based code review of a SharePoint Framework (SPFx) solution — web parts, extensions, ACEs, library components — written by citizen developers, and produce a findings report plus CSV. Use this skill whenever the user asks to review, audit, assess, or check an SPFx project, web part, or .sppkg, mentions gulp/sp-core-library/package-solution.json, or wants to know whether an SPFx solution is safe to deploy to the tenant app catalog — even if they just say "look at this web part" or "is this React SharePoint thing ok". Also use it when the user asks how to gather build outputs for an SPFx review.
---

# SPFx Code Review

Review an SPFx solution the way an experienced platform owner would before approving it for tenant deployment. The author is usually a citizen developer: capable, but likely unaware of reproducible builds, supported version pairings, least-privilege permissions, XSS, or what happens when they leave. Every finding therefore explains *why* it matters and gives a fix concrete enough to apply — a snippet or exact JSON change, not a description.

Why SPFx gets weighted differently from other app types: the code runs in the browser as the viewing user, with all of that user's permissions, on every page it's placed on. Tenant-scoped deployment and tenant-level API grants make defects tenant-wide. Security, permissions, and operability findings outrank equivalent code-smell findings.

## Reference files

Read each at the step that needs it; don't load them all up front.

| File | Read when |
|---|---|
| `references/input-gathering.md` | Inputs are missing or the user asks how to prepare them. Give the user these instructions rather than paraphrasing. |
| `references/review-sections.md` | Step 5, the section-by-section review. Work through it in order. |
| `references/rubric.md` | Step 6, rating findings. Contains the calibration examples — reread them if a rating feels uncertain. |
| `references/report-template.md` | Step 7, writing the report. |
| `OUTPUT_CONTRACT.md` (shared, adjacent to this skill or in the working directory) | Step 7. Governs file names and CSV shape for all review types. If present, it wins over the template for those details. |

## Workflow

### 1. Locate inputs and decide the tier

Look for a `review-inputs/` folder alongside the repo, and for the repo itself. Classify:

- **Tier 2** — repo plus build outputs (`01-install.log`, `02-build.log`, `05-audit.json`, `stats/`, etc.).
- **Tier 1** — repo only.
- **.sppkg-only** — no source; only `solution/` or `solution-extracted/`.

If the repo is missing entirely, or the user hasn't gathered anything, stop and hand them `references/input-gathering.md`. Tell them plainly that Tier 1 alone still produces a useful review, so they don't give up if the build fails.

If inputs are present but incomplete, proceed — record what's missing in the input manifest and let the confidence caps in the rubric do their work. Don't refuse a review over a missing lint file.

### 2. Read `context.md`

The questionnaire tells you deployment scope, hosts, user count, criticality, ownership, and data sources. Use it to calibrate severity (rubric §2), never as evidence for a finding. If it's missing, note that modifiers couldn't be applied and treat scope as "unknown," which for permissions and security findings means assume tenant-wide.

### 3. Build the solution inventory

Before hunting for defects, understand what you're looking at. Fill every block listed in `report-template.md` §3: components, deployment settings, version currency, permissions requested vs used, data sources, dependencies, bundle metrics, provisioned assets. Most of this comes from `package.json`, `config/package-solution.json`, `config/config.json`, and the `*.manifest.json` files; at Tier 2 add `manifests.json`, `05-audit.json`, `06-outdated.json`, `07-deps.json`, and `stats/`.

For "permissions requested vs used," actually search the source for each requested scope's usage (MSGraphClient calls, AadHttpClient endpoints). "Not found in code" is a strong finding, so be thorough before writing it.

### 4. Verify version compatibility — never from memory

Extract the SPFx version (`@microsoft/sp-core-library`), declared Node (`.nvmrc` / `engines`), actual Node (`00-environment.txt` if present), React, and TypeScript. Look up Microsoft's SPFx compatibility table and release notes for that SPFx version, and the Node.js release schedule for EOL status. Record each version's verified status, source URL, and date checked in the Version currency block.

If you cannot perform the lookup, or the exact pairing isn't listed, write "unverified," rate any resulting finding at Low confidence with a "verify at [URL]" line, and do not infer support from the fact that the build succeeded. A confident wrong answer here is exactly what a citizen developer would act on.

### 5. Walk the review sections

Open `references/review-sections.md` and go through all eighteen sections in order. Each lists what to examine; the section name is the finding's Category. Skipping sections because the code "looks simple" is how permission and operability problems get missed — small solutions are the ones most likely to have been copied from a tutorial with the scaffold defaults left in.

Collect observations as you go with file path and line range. Group repeated instances of one pattern into a single observation with multiple locations rather than ten separate ones.

### 6. Rate every finding

Apply `references/rubric.md`: severity by impact then likelihood, context modifiers bounded to one level, confidence by evidence type, then the tie rules (severity and confidence are independent; Tier 1 caps performance and dependency-vulnerability findings at Medium confidence; every Low-confidence finding carries a one-line "how to verify"). Check your ratings against the calibration examples before finalizing — the same code can legitimately land at three different ratings depending on who controls the input or what the evidence tier is.

### 7. Write the report and CSV

Follow `references/report-template.md` for section order and field conventions, and `OUTPUT_CONTRACT.md` for file names and the CSV. Finding IDs are `SPFX-<CAT>-NNN`. The executive summary states the tier and one of four overall recommendations: fit for tenant deployment / fit with fixes / not fit / rebuild recommended. Order the Top 10 by severity, then confidence, then breadth — a Critical/Low finding outranks a High/High one because it's the thing most worth checking.

End with the "Handoff to Documentation review" section: things you noticed that a separate documentation review should verify (build.md exists but you didn't judge its accuracy; no pipeline found; single owner per context.md). This review is code-based; documentation quality is deliberately out of scope.

## Boundaries

- Review what's observable in the repo and build outputs. Don't speculate about runtime behavior you can't see; rate it Low confidence and say how to verify.
- Don't modify the user's repo. Suggested fixes go in the report.
- Don't "fix" a failing build to get Tier 2 evidence. A failing build is a finding.
- If only a `.sppkg` is available, say the review is limited to manifests, permissions, and deployment settings, and proceed with that scope.
