# AGENTS.md — snapmcp

Visual documentation MCP server (14 tools: terminal, code, browser, file, Markdown, HTML, diff, PDF, batch, sequence, GIF, document, diagram, hint) + 3 prompts. Authoritative catalog: `src/capabilities.ts` (`TOOL_CAPABILITIES`); this file is the short operating contract for agents working in this repo.

## Commands

```bash
bun install                  # dev deps (Bun 1.4.x in CI)
npm run build                # tsc -> dist/ (required before manifest regen / e2e)
npm run typecheck
bun test tests --path-ignore-patterns='**/integration/**'   # unit suite
bun test tests/integration   # needs Playwright Chromium (`snapmcp --setup` or `bun x playwright install chromium`)
npm run generate:lhm-manifest  # after ANY tool name/description/schema change
snapmcp doctor               # diagnose install/Chromium issues
```

## Invariants (do not break silently)

- Exactly the tools in `TOOL_CAPABILITIES` (14). Adding/renaming one requires, in the same PR: capabilities entry + limits, `server.json` `_meta` list, `glama.json`, count assertions in tests, docs (README/tools/llms), and `npm run build && npm run generate:lhm-manifest`.
- Every tool advertises `outputSchema` and returns matching `structuredContent` (`src/results.ts` is the single source). Errors: `isError: true` text only.
- Results are saved paths by default (token policy). Inline images are opt-in (`returnImage` / `SNAPMCP_RETURN_IMAGES`, 8 MB cap).
- Security defaults: SSRF on (DNS-pinned validating proxy), file reads deny-all until `SNAPMCP_ALLOWED_PATHS`, outputs confined to `SNAPMCP_DIR`, synthetic pages JS-disabled except `capture_diagram` (vendored Mermaid, network blocked). See SECURITY.md before touching these.
- `src/renderer.ts` is a barrel; implementation lives in `src/render/` (themes/templates/browser-session/captures).

## Release

1. Bump `package.json`, `server.json` (both version fields), `glama.json` together; CHANGELOG entry dated.
2. `npm run build && npm run generate:lhm-manifest` (manifest version follows package.json).
3. Validate registry metadata BEFORE tagging: `mcp-publisher validate ./server.json` (description must be ≤ 100 chars).
4. Tag `vX.Y.Z` and push via PR to `main` (branch is protected; build branches on current `origin/main` — never on a stale local chain, rebase-merges rewrite SHAs).
5. Release workflow publishes npm (OIDC), GitHub Release, and MCP Registry; verify all three after.

## Never claim

- Browser interaction (click/fill/login) — that is Playwright MCP's lane.
- Perfect sanitization or complete isolation for hostile sites.
- A Glama listing update via the "Add Server" form (creates a duplicate; Glama recrawls the repo).
