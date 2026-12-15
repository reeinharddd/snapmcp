# Competitive positioning

> snapmcp is the visual documentation MCP server for agents that produce
> artifacts for humans. It is not a browser-automation server: it never
> clicks, types, logs in as you, or reads accessibility trees back into
> the model.

## The landscape (reviewed 2026-12-15)

| Competitor | Kind | Stars / reach | Overlap with snapmcp | Where they win | Where snapmcp wins |
|---|---|---|---|---|---|
| Microsoft Playwright MCP | Local interaction MCP | ~41k stars, preinstalled in many clients | `browser_take_screenshot` (viewport/full-page/element), PDF behind `--caps vision,pdf` | Driving pages, forms, a11y snapshots; the screenshot returns to the model | Everything that is not a web page: terminal, code, diff, Markdown, HTML, GIF/MP4, captioned documents; path-only results and security boundaries |
| Chrome DevTools MCP (Google) | Debugging MCP | ~60k stars | Screenshot-adjacent (performance traces, console) | Answering "why is this page slow/leaking" | Documentation artifacts; DevTools is a diagnostic instrument, not a publisher |
| ScreenshotOne MCP | Hosted screenshot MCP (OAuth, remote) | Hosted service | Website screenshots, full-page slicing, Markdown extraction | Remote/cloud agents, no local browser, anti-bot surface of a hosted fleet | Local/private pages, synthetic content (terminal/code/diff), zero per-call cost, files never leave the machine |
| Browserless MCP | Hosted Chrome | Hosted service | Screenshots plus scraping/agent flows | Managed stateful Chrome, crawling | Self-hosted determinism, document composition, deny-all file/SSRF security model |
| Puppeteer community MCPs | Local, community | Fragmented | Page screenshots | JS teams already on Puppeteer | Maintained contract: output schemas, structured results, pinned manifests, CI drift guards |
| charmbracelet/freeze + Carbon | CLI/web image tools (not MCP) | ~5k / ~36k stars | Code and terminal images | Human-in-the-loop TUI, SVG/WebP output, `brew install` zero-to-image | Agent-native: MCP discovery, batch/sequence/document composition, PDF/GIF/MP4, security defaults |
| Vendor CLI skills (playwright-cli, chrome-devtools-cli) | Skill + CLI pattern | Growing since 2026 | Agent-driven capture via shell | Lowest context overhead for browser driving | snapmcp ships the same discovery story (`snapmcp-hint`, `capabilities --json`, SKILL.md) for documentation artifacts |

## Positioning statement

For maintainers, DevRel, and teams whose agents must leave behind
human-readable evidence (PR descriptions, tutorials, release notes, QA
records), snapmcp turns terminal output, code, diffs, pages, and documents
into polished, captioned artifacts through 13 bounded, security-hardened
MCP tools — without spending vision tokens on images nobody asked to see.

## Messaging rules

- Lead with the artifact and the audience ("documentation for humans"),
  never with "screenshot tool". Screenshot is a commodity owned by
  Playwright MCP and hosted APIs.
- Against Playwright MCP: complementary, not competitive. The honest
  routing question is "should the agent be *in* a browser doing things,
  or *outside* one producing output?".
- Against freeze/Carbon: they serve humans at a terminal; snapmcp serves
  agents that compose documents. Same pixels, different operator.
- Against hosted screenshot MCPs: privacy, determinism, and composition
  (documents/PDF/Office) — they sell reach.
- Never claim browser interaction, authenticated scraping, or perfect
  sanitization (see SECURITY.md).

## Moat, honestly assessed

Capabilities are copyable in a weekend; the defensible parts are the
contract discipline (output schemas on every tool, structured payloads,
drift-guarded marketplace manifests), the security model (DNS-pinned
SSRF proxy, deny-all file reads, output confinement), and discovery
surfaces (`snapmcp-hint`, capability manifest, CLI JSON, llms.txt,
prompts, skill). Distribution — registries, directories, the GitHub
Action, and the skill — is therefore treated as a first-class feature,
not marketing afterthought.

## Channels

npm (trusted publishing with provenance), the official MCP Registry
(`io.github.reeinharddd/snapmcp`), Glama, LobeHub Marketplace, Docker
MCP Catalog and awesome-mcp lists (see `docs/gtm-kit.md` for the exact
state of each listing), plus the reusable GitHub Action for PR evidence.
