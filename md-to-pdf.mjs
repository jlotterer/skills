#!/usr/bin/env node
// md-to-pdf: convert a Markdown file to PDF.
// Needs only Node.js 18+ and an installed Chromium-based browser (Edge, Chrome,
// Chromium or Brave). No npm install, no Python, no virtual environment: the
// Markdown parser and syntax highlighter are bundled in ./vendor.

import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { Marked } from "./vendor/marked.esm.js";
import hljs from "./vendor/highlight.min.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(HERE, "..");

const HELP = `Usage: node md-to-pdf.mjs <input.md> [options]

Options:
  -o, --output <file.pdf>   Output path (default: input name with .pdf, same folder)
      --page-size <size>    A4 (default), Letter, Legal, A3, A5
      --landscape           Landscape orientation
      --margin <css>        Page margin, e.g. 20mm or "15mm 20mm" (default: 20mm 18mm)
      --css <file.css>      Extra stylesheet applied after the default one
      --title <text>        Document title (default: front matter title, first heading, or file name)
      --no-page-numbers     Leave out the "page / pages" footer
      --no-highlight        Leave code blocks uncoloured
      --browser <path>      Browser executable to use (or set MD_TO_PDF_BROWSER)
      --html                Also keep the intermediate HTML next to the PDF
      --check               Report which browser would be used, then exit
  -h, --help                Show this help
`;

function fail(message, code = 1) {
  console.error(`md-to-pdf: ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const opts = {
    input: null, output: null, pageSize: "A4", landscape: false, margin: "20mm 18mm",
    css: null, title: null, pageNumbers: true, highlight: true, browser: null,
    keepHtml: false, check: false,
  };
  const needValue = (i, flag) => {
    if (i + 1 >= argv.length) fail(`${flag} needs a value`, 2);
    return argv[i + 1];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case "-h": case "--help": process.stdout.write(HELP); process.exit(0); break;
      case "-o": case "--output": opts.output = needValue(i, a); i++; break;
      case "--page-size": opts.pageSize = needValue(i, a); i++; break;
      case "--margin": opts.margin = needValue(i, a); i++; break;
      case "--css": opts.css = needValue(i, a); i++; break;
      case "--title": opts.title = needValue(i, a); i++; break;
      case "--browser": opts.browser = needValue(i, a); i++; break;
      case "--landscape": opts.landscape = true; break;
      case "--no-page-numbers": opts.pageNumbers = false; break;
      case "--no-highlight": opts.highlight = false; break;
      case "--html": opts.keepHtml = true; break;
      case "--check": opts.check = true; break;
      default:
        if (a.startsWith("-")) fail(`unknown option ${a}\n\n${HELP}`, 2);
        if (opts.input) fail(`only one input file is supported (got "${opts.input}" and "${a}")`, 2);
        opts.input = a;
    }
  }
  return opts;
}

// ---------------------------------------------------------------- browser

function onPath(names) {
  const finder = process.platform === "win32" ? "where" : "which";
  for (const name of names) {
    const r = spawnSync(finder, [name], { encoding: "utf8" });
    if (r.status === 0) {
      const first = r.stdout.split(/\r?\n/).find((l) => l.trim());
      if (first) return first.trim();
    }
  }
  return null;
}

function findBrowser(explicit) {
  const wanted = explicit || process.env.MD_TO_PDF_BROWSER || process.env.CHROME_PATH;
  if (wanted) {
    if (fs.existsSync(wanted)) return wanted;
    const found = onPath([wanted]);
    if (found) return found;
    fail(`browser not found at "${wanted}"`, 3);
  }
  const candidates = [];
  if (process.platform === "win32") {
    const roots = [process.env["PROGRAMFILES(X86)"], process.env.PROGRAMFILES, process.env.LOCALAPPDATA].filter(Boolean);
    for (const rel of [
      "Microsoft\\Edge\\Application\\msedge.exe",
      "Google\\Chrome\\Application\\chrome.exe",
      "BraveSoftware\\Brave-Browser\\Application\\brave.exe",
      "Chromium\\Application\\chrome.exe",
    ]) for (const root of roots) candidates.push(path.join(root, rel));
  } else if (process.platform === "darwin") {
    for (const base of ["/Applications", path.join(os.homedir(), "Applications")]) {
      candidates.push(
        `${base}/Google Chrome.app/Contents/MacOS/Google Chrome`,
        `${base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
        `${base}/Chromium.app/Contents/MacOS/Chromium`,
        `${base}/Brave Browser.app/Contents/MacOS/Brave Browser`,
      );
    }
  }
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return onPath([
    "google-chrome", "google-chrome-stable", "chromium", "chromium-browser",
    "microsoft-edge", "microsoft-edge-stable", "brave-browser", "msedge", "chrome",
  ]);
}

// ---------------------------------------------------------------- markdown

function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// Strips a leading YAML front matter block and returns its simple key: value pairs.
function splitFrontMatter(src) {
  const m = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) return { meta: {}, body: src.replace(/^﻿/, "") };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  return { meta, body: src.slice(m[0].length) };
}

function makeSlugger() {
  const seen = new Map();
  return (text) => {
    const base = text.toLowerCase().trim()
      .replace(/<[^>]+>/g, "")
      .replace(/&[a-z0-9#]+;/gi, "")
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s+/g, "-") || "section";
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n === 0 ? base : `${base}-${n}`;
  };
}

function renderMarkdown(body, { highlight }) {
  const slug = makeSlugger();
  let firstHeading = null;
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const plain = html.replace(/<[^>]+>/g, "");
        if (firstHeading === null && depth === 1) firstHeading = plain;
        return `<h${depth} id="${escapeHtml(slug(plain))}">${html}</h${depth}>\n`;
      },
      code({ text, lang }) {
        const language = (lang || "").trim().split(/\s+/)[0];
        let inner = escapeHtml(text);
        let cls = "";
        if (highlight && language && hljs.getLanguage(language)) {
          try {
            inner = hljs.highlight(text, { language, ignoreIllegals: true }).value;
            cls = ` class="hljs language-${escapeHtml(language)}"`;
          } catch { /* fall back to plain text */ }
        }
        return `<pre><code${cls}>${inner}\n</code></pre>\n`;
      },
    },
  });
  const html = marked.parse(body);
  return { html, firstHeading };
}

// Makes relative src/href values absolute file URLs so images and local links
// resolve even though the HTML is rendered from a temp folder.
function absolutizeUrls(html, baseDir) {
  const baseUrl = pathToFileURL(baseDir + path.sep);
  return html.replace(/(<(?:img|source|video|audio|a|link)\b[^>]*?\s(?:src|href)=)(["'])(.*?)\2/gi, (all, pre, q, url) => {
    if (!url || url.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith("//")) return all;
    try {
      return `${pre}${q}${escapeHtml(new URL(url, baseUrl).href)}${q}`;
    } catch {
      return all;
    }
  });
}

const PAGE_SIZES = new Set(["a3", "a4", "a5", "letter", "legal", "tabloid", "ledger", "b4", "b5"]);

function buildHtml({ bodyHtml, title, lang, opts }) {
  const read = (p) => fs.readFileSync(p, "utf8");
  if (!PAGE_SIZES.has(opts.pageSize.toLowerCase())) {
    fail(`unsupported page size "${opts.pageSize}" (use A4, Letter, Legal, A3 or A5)`, 2);
  }
  if (/[;{}<>]/.test(opts.margin)) fail(`invalid --margin value "${opts.margin}"`, 2);
  const size = `${opts.pageSize}${opts.landscape ? " landscape" : ""}`;
  const footer = opts.pageNumbers
    ? `@bottom-center { content: counter(page) " / " counter(pages); font-size: 8.5pt; color: #777; font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }`
    : "";
  const css = [
    `@page { size: ${size}; margin: ${opts.margin}; ${footer} }`,
    read(path.join(SKILL_DIR, "assets", "default.css")),
    opts.highlight ? read(path.join(HERE, "vendor", "highlight-github.min.css")) : "",
    // highlight.js themes add their own padding/background; keep ours.
    "pre code.hljs { padding: 0; background: transparent; }",
    opts.css ? read(opts.css) : "",
  ].join("\n").replace(/<\/style/gi, "<\\/style");
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
${css}
</style>
</head>
<body>
<main class="markdown-body">
${bodyHtml}
</main>
</body>
</html>
`;
}

// ---------------------------------------------------------------- printing

function printToPdf({ browser, htmlPath, pdfPath, profileDir, timeoutMs = 120000 }) {
  const args = [
    "--headless",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--hide-scrollbars",
    `--user-data-dir=${profileDir}`,
    "--no-pdf-header-footer",      // current flag
    "--print-to-pdf-no-header",    // older Chrome/Edge
    `--print-to-pdf=${pdfPath}`,
  ];
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  if (process.platform === "linux" && (isRoot || process.env.MD_TO_PDF_NO_SANDBOX === "1")) args.push("--no-sandbox");
  args.push(pathToFileURL(htmlPath).href);

  return new Promise((resolve, reject) => {
    const child = spawn(browser, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (d) => { stderr = (stderr + d).slice(-4000); });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`browser timed out after ${timeoutMs / 1000}s`));
    }, timeoutMs);
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (fs.existsSync(pdfPath) && fs.statSync(pdfPath).size > 0) resolve();
      else reject(new Error(`browser exited with code ${code} and wrote no PDF\n${stderr.trim()}`));
    });
  });
}

// ---------------------------------------------------------------- main

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  const major = Number(process.versions.node.split(".")[0]);
  if (major < 18) fail(`Node.js 18 or newer is required (found ${process.versions.node})`, 3);

  const browser = findBrowser(opts.browser);
  if (opts.check) {
    console.log(`node:    ${process.versions.node}`);
    console.log(`browser: ${browser ?? "NOT FOUND"}`);
    process.exit(browser ? 0 : 3);
  }
  if (!opts.input) { process.stdout.write(HELP); process.exit(2); }
  if (!browser) {
    fail("no Chromium-based browser found. Install Microsoft Edge, Google Chrome, Chromium or Brave, " +
      "or pass --browser <path> (or set MD_TO_PDF_BROWSER).", 3);
  }

  const input = path.resolve(opts.input);
  if (!fs.existsSync(input) || !fs.statSync(input).isFile()) fail(`input file not found: ${input}`, 2);
  if (opts.css) {
    opts.css = path.resolve(opts.css);
    if (!fs.existsSync(opts.css)) fail(`stylesheet not found: ${opts.css}`, 2);
  }
  const output = path.resolve(opts.output ?? input.replace(/\.(md|markdown|mdown|mkd|txt)$/i, "") + ".pdf");
  if (output === input) fail("output path is the same as the input file", 2);
  fs.mkdirSync(path.dirname(output), { recursive: true });

  const { meta, body } = splitFrontMatter(fs.readFileSync(input, "utf8"));
  const { html: rawHtml, firstHeading } = renderMarkdown(body, { highlight: opts.highlight });
  const bodyHtml = absolutizeUrls(rawHtml, path.dirname(input));
  const title = opts.title || meta.title || firstHeading || path.basename(input).replace(/\.[^.]+$/, "");
  const html = buildHtml({ bodyHtml, title, lang: meta.lang || "en", opts });

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "md-to-pdf-"));
  const htmlPath = path.join(work, "document.html");
  const tmpPdf = path.join(work, "document.pdf");
  try {
    fs.writeFileSync(htmlPath, html);
    await printToPdf({ browser, htmlPath, pdfPath: tmpPdf, profileDir: path.join(work, "profile") });
    fs.copyFileSync(tmpPdf, output);
    if (opts.keepHtml) fs.copyFileSync(htmlPath, output.replace(/\.pdf$/i, "") + ".html");
  } catch (e) {
    fail(e.message, 1);
  } finally {
    try { fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 }); } catch { /* temp folder; ignore */ }
  }

  const kb = (fs.statSync(output).size / 1024).toFixed(0);
  console.log(`PDF written: ${output} (${kb} KB)`);
}

main();
