# Preparing your SPFx solution for review

This page tells you exactly what to collect and where to put it. There are two levels:

- **Tier 1 — the code.** Always required. A review on the code alone is still useful, so if the build steps below don't work for you, stop there and run the review anyway.
- **Tier 2 — the code plus build outputs.** Do this if you can. It lets the review measure bundle size, check for known-vulnerable packages, and confirm the build actually works on a clean machine.

Everything goes in a folder named `review-inputs` next to your project's `package.json`. Add `review-inputs/` to your `.gitignore` so it isn't committed.

Target layout when you're done:

```
review-inputs/
  context.md            # six short questions (see step 1)
  00-environment.txt
  01-install.log
  02-build.log
  03-bundle.log
  04-package.log
  05-audit.json
  06-outdated.json
  07-deps.json
  08-lint.json          # optional
  git-log.txt
  manifests.json        # copied from temp/manifests.json
  stats/                # copied from temp/stats/
  solution/             # copied .sppkg
```

Files you can't produce are simply left out. The review reports what was missing.

---

## Step 1 — Answer the context questions (2 minutes)

Create `review-inputs/context.md` and answer these in plain language:

1. Where is this deployed today — the tenant app catalog, a site collection app catalog, or not deployed yet?
2. Where does it show up — SharePoint pages, Teams, Viva Connections, more than one?
3. Roughly how many people use it, and is it business-critical (would someone's work stop if it broke)?
4. Who built it, who maintains it now, and are they the same person?
5. Which lists, libraries, or external systems does it read from or write to?
6. Has anyone other than the original author ever rebuilt it from source?

These answers help the review judge how serious each finding is. They aren't used as evidence, so estimates are fine.

## Step 2 — Confirm the code is complete (Tier 1)

Check that your project folder contains these. If something is missing, that's fine — note it and continue. The review will report on it.

- `package.json` and `package-lock.json` (or `yarn.lock` / `pnpm-lock.yaml` — note which)
- `.nvmrc`, `.node-version`, or an `"engines"` entry in `package.json`
- `config/` folder with `config.json`, `package-solution.json`, `serve.json`, `write-manifests.json`, `deploy-azure-storage.json`
- `tsconfig.json`, an ESLint config (`.eslintrc.js` or similar), `gulpfile.js`
- `src/` with your components and their `*.manifest.json` files
- `sharepoint/assets/` if your solution creates lists or fields
- `loc/` folders inside each component
- Any pipeline files (`.github/workflows/`, `azure-pipelines.yml`)
- Any docs at the root (`README.md`, `build.md`, `CHANGELOG.md`)
- `.gitignore`

Then save your commit history. In a terminal, from the project folder:

```
git log --oneline > review-inputs/git-log.txt
```

If the project isn't in git, skip this — the review will note it.

**If all you have is a `.sppkg` file and no source code:** it's a zip file. Rename a copy to `.zip`, extract it, and put the extracted `ClientSideAssets` and `_rels` folders into `review-inputs/solution-extracted/`. The review will be limited to what the manifests show — deployment settings and permissions — and will say so.

## Step 3 — Build outputs (Tier 2, if you can)

Each command saves its output to a file. Run them in order. **If a step fails, save the log and keep going** — the failure itself is useful information, and later steps may still work. Don't spend time trying to fix the build.

### 3a. Get the right Node.js version

SPFx only works with specific Node.js versions, and this is the most common reason builds fail. Look in `.nvmrc` or the `"engines"` entry in `package.json` for the required version. If there isn't one, look up the SPFx version in `package.json` (the `@microsoft/sp-core-library` entry) in Microsoft's SPFx compatibility table.

Install that version using nvm (Mac/Linux) or nvm-windows. If you can't change your Node version, record what you have in the next step and continue anyway — the review will flag the mismatch.

### 3b. Record your environment

Bash / Mac / Linux:
```
(node -v; npm -v; npx gulp --version) > review-inputs/00-environment.txt 2>&1
```

PowerShell:
```
node -v, (npm -v), (npx gulp --version) | Out-File review-inputs/00-environment.txt
```

If a command's output doesn't land in the file, just paste what the terminal showed into the file by hand. That's true for every step below.

### 3c. Install packages

If `package-lock.json` exists:
```
npm ci > review-inputs/01-install.log 2>&1
```
Otherwise:
```
npm install > review-inputs/01-install.log 2>&1
```
Add a line at the top of the log saying which one you ran. (PowerShell: replace `> file 2>&1` with `*> file` in this and all following commands.)

**If install fails:** save the log, skip to step 3g only if a `node_modules` folder exists, otherwise you're done with Tier 2. Run the review at Tier 1.

### 3d. Build
```
npx gulp clean > review-inputs/02-build.log 2>&1 && npx gulp build >> review-inputs/02-build.log 2>&1
```
**If build fails:** save the log, skip 3e and 3f, and do 3g.

### 3e. Bundle
```
npx gulp bundle --ship > review-inputs/03-bundle.log 2>&1
```
Then copy `temp/manifests.json` to `review-inputs/manifests.json` and copy the whole `temp/stats/` folder to `review-inputs/stats/`. If `temp/stats/` doesn't exist, skip it.

**If bundle fails:** save the log; `temp/manifests.json` may still exist from the build — copy it if so. Continue.

### 3f. Package
```
npx gulp package-solution --ship > review-inputs/04-package.log 2>&1
```
Copy the `.sppkg` from `sharepoint/solution/` into `review-inputs/solution/`.

### 3g. Dependency checks

Run these even if the build failed, as long as `npm install` succeeded:

```
npm audit --json > review-inputs/05-audit.json 2>&1
npm outdated --json > review-inputs/06-outdated.json 2>&1
npm ls --depth=0 --json > review-inputs/07-deps.json 2>&1
```

`npm audit` reports an error status when it finds vulnerabilities — that's expected, and the file is still written.

### 3h. Lint (optional)
```
npx eslint "src/**/*.{ts,tsx}" -f json -o review-inputs/08-lint.json
```
Skip if this errors; newer SPFx versions already include lint output in `02-build.log`.

## Step 4 — Things not to do

- Don't delete `temp/`, `lib/`, or any `.sppkg` files you find already committed in the project. If they shouldn't be there, the review will say so.
- Don't edit code to make the build pass. The review needs to see the project as it is.
- Don't commit the `review-inputs/` folder.

## Done

Start the review and point it at your project folder. It will list which inputs it found and which tier it ran at.
