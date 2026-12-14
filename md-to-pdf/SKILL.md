---
name: md-to-pdf
description: Convert a Markdown (.md) file to a styled PDF using Node.js and the Chrome or Edge browser already installed on the machine. Use when the user asks to convert, export, print or save Markdown as PDF, or to "make a PDF" from a .md file. No pip, npm install or virtual environment is needed.
argument-hint: "<file.md> [output.pdf] [A4|Letter] [landscape]"
---

# Markdown to PDF

Converts one Markdown file to a PDF with the bundled script [md-to-pdf.mjs](./scripts/md-to-pdf.mjs).
The script is self-contained: its Markdown parser and syntax highlighter are in `scripts/vendor/`, and it
prints through a Chromium-based browser that is already installed (Edge, Chrome, Chromium or Brave).

Do not create a virtual environment, and do not run `pip install`, `npm install` or `npx` for this task.

## Steps

1. Work out the input file. Use the path the user gave; if they named no file, use the Markdown file that is
   open in the editor; if that is still unclear, ask which file. Never guess between several files.
2. Run the script in the terminal with Node. `scripts/md-to-pdf.mjs` sits next to this SKILL.md, so call it by
   its absolute path and put every path in double quotes:

   ```
   node "<this skill's folder>/scripts/md-to-pdf.mjs" "<input.md>"
   ```

   With no `-o`, the PDF is written next to the input with the same name and a `.pdf` extension.
3. Add options only when the user asked for them:

   | User wants | Option |
   |---|---|
   | A specific output path | `-o "<file.pdf>"` |
   | US Letter, Legal, A3, A5 (default is A4) | `--page-size Letter` |
   | Landscape | `--landscape` |
   | Different margins | `--margin 25mm` or `--margin "15mm 20mm"` |
   | Their own look | `--css "<file.css>"` (applied after [the default stylesheet](./assets/default.css)) |
   | A specific document title | `--title "<text>"` |
   | No page numbers | `--no-page-numbers` |
   | Uncoloured code blocks | `--no-highlight` |
   | The HTML as well | `--html` |

4. The script prints `PDF written: <path> (<size>)` on success. Tell the user that path. Do not open, read or
   re-check the PDF unless they ask.

## Several files

The script takes one input per run. For several files, run it once per file. To get one combined PDF, ask
before concatenating, because the order and the page breaks are the user's call.

## If it fails

| Message | What to do |
|---|---|
| `node` is not recognised / command not found | Node.js is missing. Tell the user to install Node.js 18 or newer (nodejs.org), then restart VS Code. Do not switch to Python. |
| `Node.js 18 or newer is required` | Tell the user to update Node.js. |
| `no Chromium-based browser found` | Ask the user where Chrome or Edge is installed and rerun with `--browser "<path>"`, or have them install one. |
| `browser exited with code ... and wrote no PDF` | Show the error text. On Linux in a container, rerun with the environment variable `MD_TO_PDF_NO_SANDBOX=1`. |
| `browser timed out` | Usually a remote image that cannot be reached. Tell the user and offer to rerun after they fix or remove it. |

`node "<this skill's folder>/scripts/md-to-pdf.mjs" --check` prints the Node version and the browser it would use.

## What the output supports

GitHub-flavoured Markdown: headings, tables, task lists, strikethrough, fenced code with syntax colours for
common languages, blockquotes, links (including `#heading` links inside the document), local and remote
images, and raw HTML. A leading YAML front matter block is not printed; its `title` becomes the PDF title.
`<div class="page-break"></div>` in the Markdown starts a new page.

Not supported: Mermaid diagrams, LaTeX math and automatic tables of contents. Say so if the document uses
them, and do not try to work around it by installing packages.
