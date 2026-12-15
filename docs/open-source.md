# Open source: contributing and being contributed to

snapmcp is MIT-licensed and maintained in the open. This page covers both
directions: how others contribute here, and how the project contributes
back to the ecosystem it depends on.

## Ways to contribute

| Path | How | Good first step |
|---|---|---|
| Bug reports | GitHub issue with `snapmcp doctor --json` output, client + version, and the exact tool call | Use the bug template; redact paths/tokens |
| Feature requests | GitHub issue describing the artifact a human reader needs (not the tool name) | Use the feature template; say how you would verify it |
| Code | Fork, branch from `main`, keep tools thin (see ARCHITECTURE.md), add tests next to the change | `bun test` + `npm run typecheck` + `npm run build` must pass |
| Docs | README/docs fixes are first-class PRs; claims must match the shipped behaviour | Run the local verification snippets in docs/mcp-ecosystem.md |
| Directories/listings | Keep server.json, glama.json, and lhm.plugin.json in sync with tools/list | After any schema/description change: `npm run build && npm run generate:lhm-manifest` |
| Ecosystems | File upstream issues (SDK, Playwright) with minimal reproductions extracted from snapmcp | Link the upstream issue back into the snapmcp issue |

Label guidance: `good first issue` issues are deliberately small and
self-contained (docs, translations of error messages, new Shiki theme
exposure). Anything touching security boundaries (SSRF, file allowlist,
output confinement, synthetic rendering) needs a test that demonstrates
the boundary before and after the change.

## Maintainer checklist for a release

1. Land changes on `main` with CI green (unit + integration + audit +
   package/container smokes are merge gates).
2. Regenerate `lhm.plugin.json` (`npm run generate:lhm-manifest`) and
   update `server.json`/`glama.json` descriptions and environment lists.
3. Bump `package.json`, `server.json`, and `glama.json` versions together;
   add the CHANGELOG entry.
4. Tag `vX.Y.Z`. The release workflow publishes npm (OIDC trusted
   publishing + provenance), creates the GitHub Release, waits for npm
   propagation, and publishes to the MCP Registry.
5. Verify the registry serves the new version
   (`registry.modelcontextprotocol.io/v0/servers/<name>/versions`) and
   spot-check Glama/LobeHub after their crawls.

## How snapmcp gives back

- **Upstream first:** bugs found in `@modelcontextprotocol/sdk`,
  Playwright, Shiki, or gifenc are reported upstream with reproductions;
  snapmcp pins patched transitives via `overrides` only until the fix
  lands upstream.
- **Registry hygiene:** the MCP Registry entry, Glama, and LobeHub
  listings are generated from the shipped server (never hand-written
  marketing copy), so directories display the real contract.
- **Reusable automation:** the GitHub Action in `action.yml` is published
  for reuse in any repository, not just this one.
- **Documentation commons:** `llms.txt`, the capability manifest, and
  `docs/agents.md` are written so other MCP servers can copy the pattern.

## Code of conduct

Be direct, be factual, no emojis in code/docs. Disagree with evidence.
See CONTRIBUTING.md for the day-to-day rules.
