---
description: Looking at the rendered result cheaply: what `check --layout` analyzes and how to inspect only the flagged pages
---

# Layout check and visual inspection

**Look at pages, not at whole documents.** Render only the cover, the table of contents and the pages `handover check --layout` flags, one page at a time at 60 dpi (`pdftoppm -f N -l N -r 60 -png …`). Never build contact sheets of every page: each page image costs about 1,500 tokens every time the context is re-read.

**Run `handover check --layout` after building and visually inspect only the flagged pages, the cover and the TOC.** It analyzes each `.docx` (and PDF when present with `pdftotext` on PATH) for wide tables, overflowing cell tokens, oversized/tiny images, orphan headings, sparse pages and long split tables. `--layout` only points to pages; it does not approve layout. Always render and inspect the cover, the table of contents, and every page flagged by `--layout` (plus any skipped checks noted in its output).

Typical visual problems to look for: cut-off or blurry images, tables broken across pages, empty pages, headings left alone at the bottom of a page, long commands or identifiers cut off, tables that do not fit the page.
