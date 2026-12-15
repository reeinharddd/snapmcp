# Token efficiency

snapmcp is designed so an agent can generate visual documentation without
paying vision-token prices for every capture. This page quantifies the
defaults and the opt-ins.

## The default: saved paths, not image bytes

Every capture/document tool returns a short text line, the saved absolute
path, and a structured payload (`path`, `format`, `bytes`, and pixel
dimensions for raster artifacts). The image never enters the model context
unless a human or agent explicitly asks for it.

| Result mode | Approx. context cost | When to use |
|---|---|---|
| Saved path + structured payload (default) | ~50-150 tokens | Documentation generation: the artifact is for a human reader, PR, or file on disk |
| Inline image content block (`returnImage: true` per call, or `SNAPMCP_RETURN_IMAGES=true`) | Roughly `width * height / 750` tokens on Claude-style vision pricing (provider-dependent): a 1280x800 capture is ~1,400 tokens, a 3840-wide full-page capture can exceed 5,000 | Visual QA loops where the agent itself must look at the result before reporting |

Inline returns are capped at 8 MB per artifact and only support PNG/JPEG;
oversized captures fail loudly with guidance instead of silently degrading
to a path-only result the client believed included the image. Use
`SNAPMCP_FORMAT=jpeg` (and `SNAPMCP_QUALITY`) for inline QA captures.

## Practices that save tokens

- **Discover before loading docs.** `tools/list` is canonical; when the
  right tool is unclear, call `snapmcp-hint` with a natural-language query,
  read the `snapmcp://capabilities` resource, or run
  `snapmcp search "<intent>" --json`. All return ranked, compact matches.
- **Start from an MCP prompt.** `document_changes`, `visual_qa`, and
  `tutorial_steps` encode the full workflow (which tools, in which order)
  so the agent does not spend tokens exploring.
- **Batch independent captures.** One `capture_batch` call (up to 10
  captures) replaces up to 10 round trips and their repeated tool schemas.
- **Capture ranges, not whole files.** `startLine`/`endLine` on
  `capture_code`/`capture_file` keep images (and any inline cost) small.
- **Compose documents server-side.** `capture_document` embeds up to 30
  captioned captures in MD/HTML/PDF/PPTX/DOCX in one call instead of
  returning every image to the chat.
- **Prefer GIF/MP4 sequences for processes.** One `capture_sequence` call
  replaces a step-by-step narration plus N separate tool calls.
- **Load the skill, not the manual.** `skills/snapmcp/SKILL.md` is the
  concise operating contract for agents; the full reference stays in
  [`docs/tools.md`](./tools.md) for humans.

## What paths cannot do

Path-only results cannot be *seen* by a text-only model. If the task is
"look at this page and tell me what is wrong", opt into
`returnImage: true` for that single capture (or read the saved file with
host tools that support images). The default exists for the common case
where the artifact is the deliverable, not the feedback.
