---
name: snapmcp
description: Use snapmcp when a task needs a visual artifact for a human reader: terminal output screenshots, syntax-highlighted code images, git diff images, web page screenshots or PDFs, rendered Markdown/HTML, animated GIF/MP4 sequences, or captioned documents (Markdown, HTML, PDF, PowerPoint, Word). Use it for PR evidence, tutorials, release notes, and visual QA records. Do not use it to drive a browser (click/fill/login) - that is Playwright MCP territory.
---

# snapmcp - visual documentation artifacts

## Choose the tool

| Intent | Tool |
|---|---|
| CLI output / command evidence | `capture_terminal` |
| Code snippet (text already in context) | `capture_code` |
| Code file on disk | `capture_file` (only under `SNAPMCP_ALLOWED_PATHS`; otherwise pass text to `capture_code`) |
| Public web page screenshot | `capture_browser` (add `selector`, `clip`, or `waitFor` for element/SPA captures) |
| Page to PDF | `capture_pdf` |
| Rendered Markdown / HTML | `capture_markdown` / `capture_html` |
| Unified diff image | `capture_diff` |
| Mermaid diagram / flowchart | `capture_diagram` (vendored, offline) |
| Many independent stills at once | `capture_batch` (max 10) |
| Ordered steps, motion | `capture_sequence` (optional GIF, or MP4 with `compileVideo` when ffmpeg exists) |
| Animation from captures | `capture_gif` |
| Guide/report/deck combining captures | `capture_document` (MD/HTML/PDF/PPTX/DOCX) |
| Unsure which tool | `snapmcp-hint` with a natural-language query, or read `snapmcp://capabilities` |

Prefer the MCP prompts when available: `document_changes`, `visual_qa`,
`tutorial_steps` encode complete workflows.

## Token rules

- Results are saved paths + structured payloads by default. Do not ask for
  inline images unless you must *look* at the capture (visual QA).
- Inline opt-in: `returnImage: true` on one capture call at a time
  (roughly width*height/750 vision tokens; refused above 8 MB).
- Use line ranges, JPEG format, and `capture_batch`/`capture_document` to
  avoid many round trips.

## Boundaries

- URL tools are HTTP(S)-only with SSRF protection on by default; private
  or localhost targets are blocked. Never work around it.
- File reads are deny-all until `SNAPMCP_ALLOWED_PATHS` is configured.
- All outputs stay inside `SNAPMCP_DIR`. Cite the returned paths.
- snapmcp never interacts with pages: no clicks, fills, or logins.

## Setup

```bash
npm install -g snapmcp && snapmcp init   # installs Playwright Chromium
snapmcp doctor                            # diagnose a broken install
```

Remote/cloud clients: `snapmcp --http` serves the same tools over
Streamable HTTP (set `SNAPMCP_HTTP_TOKEN` before binding beyond localhost).
