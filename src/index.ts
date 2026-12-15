#!/usr/bin/env node
/**
 * snapmcp v2 — All-in-one MCP server for visual captures.
 *
 * Tools (14 total):
 *  capture_terminal      → synthetic terminal output           → PNG/JPEG
 *  capture_code          → syntax-highlighted code              → PNG/JPEG
 *  capture_browser       → URL screenshot                       → PNG/JPEG
 *  capture_file          → file → syntax highlighting           → PNG/JPEG
 *  capture_markdown      → rendered markdown document           → PNG/JPEG
 *  capture_html          → arbitrary HTML snippet               → PNG/JPEG
 *  capture_diff          → git diff colorization                → PNG/JPEG
 *  capture_pdf           → URL → PDF document
 *  capture_batch         → multi-capture batch                  → PNG/JPEG
 *  capture_sequence      → step-by-step sequence + GIF          → PNG/GIF
 *  capture_gif           → animated GIF from captures           → GIF
 *  capture_document      → document with embedded captures      → MD/HTML/PDF/PPTX/DOCX
 *  capture_diagram       → Mermaid diagram code (vendored)      → PNG/JPEG
 *  snapmcp-hint          → capability search and agent guidance → text
 *
 * CLI commands:
 *  snapmcp init          → interactive setup wizard
 *  snapmcp doctor        → system diagnostics (--json for CI)
 *  snapmcp test          → test capture verification
 *
 * Configuration via SNAPMCP_* env vars (see README or src/config.ts).
 *
 * Security features:
 *  - Path traversal prevention on all output filenames
 *  - Input size limits on all tools
 *  - File read validation (size, allowed paths)
 *  - Chromium sandbox detection at startup
 *  - SSRF protection on URL-based tools
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import path from "path";
import { loadConfig, formatExt } from "./config.js";
import {
  captureTerminal,
  captureCode,
  captureBrowser,
  captureFile,
  captureMarkdown,
  captureHtml,
  captureDiff,
  capturePdf,
  closeBrowser,
  ensureOutputDir,
  runCleanup,
} from "./renderer.js";
import { checkChromiumSandbox, validateUrl, SecurityError } from "./security.js";
import {
  createOutputPath,
  IMAGE_OUTPUT_EXTENSIONS,
  resolveNamedOutput,
} from "./output.js";
import { getHighlighter } from "./highlighter.js";
import { logger, setLogLevel, setLogFile, AuditEventType, closeAuditLog } from "./logger.js";
import { createGif, type GifFrame } from "./gif.js";
import { createDocument, type DocumentSection, type DocumentFormat } from "./document.js";
import { artifactResult, failureResult, type ToolResult } from "./results.js";
import { cliInit, cliDoctor, cliTest, cliCapabilities } from "./cli.js";
import { BRAND, brandPrimary, brandSecondary, brandGradient } from "./brand.js";
import { detectChrome, logChromeStatus, type DetectedChrome } from "./browser.js";
import { installPlaywrightChromium } from "./playwright-cli.js";
import {
  SERVER_INSTRUCTIONS,
  TOOL_CAPABILITIES,
  TOOL_LIMITS,
  registerCapabilityResource,
} from "./capabilities.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

// Import tool registration functions
import { registerTerminalTool } from "./tools/terminal.js";
import { registerCodeTool } from "./tools/code.js";
import { registerBrowserTool } from "./tools/browser.js";
import { registerFileTool } from "./tools/file.js";
import { registerMarkdownTool } from "./tools/markdown.js";
import { registerHtmlTool } from "./tools/html.js";
import { registerDiffTool } from "./tools/diff.js";
import { registerPdfTool } from "./tools/pdf.js";
import { registerBatchTool } from "./tools/batch.js";
import { registerSequenceTool } from "./tools/sequence.js";
import { registerGifTool } from "./tools/gif.js";
import { registerDocumentTool } from "./tools/document.js";
import { registerHintTool } from "./tools/hint.js";
import { registerDiagramTool } from "./tools/diagram.js";
import { registerPrompts } from "./prompts.js";
import { parseHttpOptions, startHttpServer } from "./http.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const VERSION = JSON.parse(
  readFileSync(resolve(__dirname, "..", "package.json"), "utf-8"),
).version;

// ─── CLI helpers ─────────────────────────────────────────────
function showHelp(): void {
  console.error(`
  ╔═══════════════════════════════════════════╗
  ║  ⬡ snapmcp v${VERSION}                     ║
  ║  Precision captures for AI agents         ║
  ╚════════════════════════════════════════════╝

  USAGE
    snapmcp                    Start MCP server (stdio)
    snapmcp --http             Start MCP server (Streamable HTTP, remote clients)
    snapmcp --help             Show this help
    snapmcp --version          Show version
    snapmcp --setup            Install Chromium + create output dir
    snapmcp init               Interactive setup wizard
    snapmcp doctor             System diagnostics
    snapmcp doctor --json      System diagnostics (JSON output)
    snapmcp test               Run test capture
    snapmcp capabilities        Show the capability catalog
    snapmcp capabilities --json Machine-readable catalog for agents/code mode
    snapmcp search "<intent>"   Find tools by natural-language intent

  TOOLS (14)
    capture_terminal     Synthetic terminal output (27 themes)
    capture_code         Syntax-highlighted code (300+ bundled languages)
    capture_browser      URL screenshots (full page or viewport)
    capture_file         File → auto-detected language → screenshot
    capture_markdown     Rendered markdown document
    capture_html         Arbitrary HTML snippet
    capture_diff         Git diffs with +/- colorization
    capture_pdf          URL → PDF document
    capture_batch        Multi-capture batch (up to ${TOOL_LIMITS.batch.maxCaptures})
    capture_sequence     Step-by-step sequence + optional GIF
    capture_gif           Animated GIF from ${TOOL_LIMITS.gif.minFrames}-${TOOL_LIMITS.gif.maxFrames} captures
    capture_document      Document (MD/HTML/PDF/PPTX/DOCX) with embedded captures
    capture_diagram      Mermaid diagram code (vendored, offline)
    snapmcp-hint          Capability search and concise agent guidance

  CLI
    init                 Interactive setup wizard
    doctor               System diagnostics
    test                 Run test capture (verifies everything works)

  CONFIG (env vars)
    SNAPMCP_DIR              Output directory (default: ./captures)
    SNAPMCP_FORMAT           png | jpeg
    SNAPMCP_QUALITY          JPEG quality 1-100
    SNAPMCP_THEME            27 themes: dark-plus, dracula, nord, catppuccin-mocha, tokyo-night...
    SNAPMCP_PADDING          Inner padding px (default: 32)
    SNAPMCP_SHADOW           none | soft | medium | strong
    SNAPMCP_WINDOW_CHROME    true/false — macOS traffic lights
    SNAPMCP_BORDER_RADIUS    0-32 px
    SNAPMCP_BADGE            true/false — snapmcp footer badge
    SNAPMCP_SECURITY_CHECKS  true/false — path traversal, size limits, etc.
    SNAPMCP_SSRF_PROTECTION  true/false — block private/local URL targets
    SNAPMCP_RETURN_IMAGES    true/false — also return image content blocks (vision tokens)
    SNAPMCP_HTTP_PORT        Port for --http (default 3000)
    SNAPMCP_HTTP_HOST        Bind host for --http (default 127.0.0.1)
    SNAPMCP_HTTP_TOKEN       Bearer token required by --http when set
    SNAPMCP_ALLOWED_PATHS    Comma/semicolon-separated file-read allowlist

  EXAMPLES
    SNAPMCP_THEME=dracula SNAPMCP_FORMAT=jpeg snapmcp
    SNAPMCP_WINDOW_CHROME=false SNAPMCP_SHADOW=strong snapmcp

  DOCS: https://github.com/reeinharddd/snapmcp
`);
}

function showVersion(): void {
  console.error(`⬡ snapmcp v${VERSION}`);
}

async function runSetup(): Promise<void> {
  const fs = await import("node:fs");
  const pt = await import("node:path");

  console.error("\n  ⬡ snapmcp — Setup\n");

  // Install Chromium
  console.error("  → Installing Chromium...");
  try {
    installPlaywrightChromium();
    console.error("  ✓ Chromium installed");
  } catch {
    console.error("  ✗ Chromium install failed. Try: npx playwright install chromium");
  }

  // Create output dir
  const outDir = process.env.SNAPMCP_DIR || "./captures";
  fs.mkdirSync(pt.resolve(outDir), { recursive: true });
  console.error(`  ✓ Output directory: ${pt.resolve(outDir)}`);

  console.error("\n  Ready! Run: snapmcp\n");
}

// ─── Banner ─────────────────────────────────────────────────
function banner(): string {
  const toolCount = TOOL_CAPABILITIES.length;
  return `
  ┌──────────────────────────────────┬
  │  ⬡ snapmcp v${VERSION}  —  ${toolCount} tools  │
  │  27 themes · GIF · Documents   │
  │  PNG / JPEG / PDF / GIF / MD   │
  │  precision captures for AI      │
  └──────────────────────────────────┘
`;
}

// ─── ANSI helpers for brand-colored output ─────────────────
const ansiPri = (t: string) => `\x1b[38;2;0;212;170m${t}\x1b[0m`;
const ansiSec = (t: string) => `\x1b[38;2;0;153;255m${t}\x1b[0m`;
const ansiBold = (t: string) => `\x1b[1m${t}\x1b[0m`;

// ─── Configuration ─────────────────────────────────────────
const config = loadConfig();
setLogLevel(config.logLevel as import("./logger.js").LogLevel);
if (process.env.SNAPMCP_LOG_FILE) {
  setLogFile(process.env.SNAPMCP_LOG_FILE);
}
const OUTPUT_DIR = path.resolve(config.outputDir);
ensureOutputDir(OUTPUT_DIR);

// Chrome status at startup
const chromeDetected = detectChrome();
logChromeStatus(chromeDetected);

// ─── Server setup ─────────────────────────────────────────
function createSnapServer(): McpServer {
  const server = new McpServer(
    {
      name: "SnapMCP",
      version: VERSION,
      description:
        "Visual documentation MCP server for AI agents: terminal, code, browser, Markdown, HTML, diffs, diagrams, PDF, GIF, and documents.",
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    },
  );
  registerAllTools(server);
  registerPrompts(server);
  registerCapabilityResource(server, VERSION);
  return server;
}

// ─── Helpers ────────────────────────────────────────────────
const ext = () => formatExt(config.format);

function outPath(prefix: string, name?: string): string {
  if (name) {
    const requestedExtension = path.extname(name).toLowerCase();
    if (
      requestedExtension &&
      !IMAGE_OUTPUT_EXTENSIONS.includes(requestedExtension as (typeof IMAGE_OUTPUT_EXTENSIONS)[number])
    ) {
      throw new SecurityError(
        `Unsupported image output extension "${requestedExtension}" (expected .png, .jpg, .jpeg, or .webp)`,
      );
    }
    const finalName = requestedExtension ? name : `${name}.${ext()}`;
    return resolveNamedOutput(OUTPUT_DIR, finalName, IMAGE_OUTPUT_EXTENSIONS);
  }
  return createOutputPath(OUTPUT_DIR, OUTPUT_DIR, prefix, ext());
}

function ok(filePath: string, opts?: { returnImage?: boolean }): ToolResult {
  runCleanup(config);
  // Inline images only make sense for raster artifacts; guarding here keeps
  // SNAPMCP_RETURN_IMAGES=true safe for non-image tools sharing this helper
  // (for example capture_pdf) instead of failing their happy path.
  const isRaster = /\.(png|jpe?g)$/i.test(filePath);
  return artifactResult(filePath, {}, undefined, {
    includeImage: isRaster && (opts?.returnImage ?? config.returnImages),
  });
}

function fail(err: unknown): ToolResult {
  return failureResult(err);
}

// ─── Register all tools ──────────────────────────────────────
const toolDeps = {
  outPath,
  ok,
  fail,
  config,
};

function registerAllTools(server: McpServer): void {
  registerTerminalTool(server, toolDeps);
  registerCodeTool(server, toolDeps);
  registerBrowserTool(server, toolDeps);
  registerFileTool(server, toolDeps);
  registerMarkdownTool(server, toolDeps);
  registerHtmlTool(server, toolDeps);
  registerDiffTool(server, toolDeps);
  registerPdfTool(server, toolDeps);
  registerBatchTool(server, toolDeps);
  registerSequenceTool(server, toolDeps);
  registerGifTool(server, toolDeps);
  registerDocumentTool(server, toolDeps);
  registerDiagramTool(server, toolDeps);
  registerHintTool(server);
}

const server = createSnapServer();

// ─── Startup ────────────────────────────────────────────────
async function main() {
  // CLI argument handling (before MCP server starts)
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    showHelp();
    process.exit(0);
  }
  if (args.includes("--version") || args.includes("-v")) {
    showVersion();
    process.exit(0);
  }
  if (args.includes("--setup")) {
    await runSetup();
    process.exit(0);
  }

  // CLI commands (non-MCP mode)
  if (args[0] === "capabilities") {
    const query = args.slice(1).filter((arg) => arg !== "--json").join(" ").trim();
    cliCapabilities(VERSION, query || undefined, args.includes("--json"));
    process.exit(0);
  }
  if (args[0] === "search") {
    const query = args.slice(1).filter((arg) => arg !== "--json").join(" ").trim();
    if (!query) {
      process.stderr.write('Usage: snapmcp search "<intent>" [--json]\n');
      process.exit(1);
    }
    cliCapabilities(VERSION, query, args.includes("--json"));
    process.exit(0);
  }
  if (args.includes("init")) {
    await cliInit(config);
    process.exit(0);
  }
  if (args.includes("doctor")) {
    const result = await cliDoctor(config, args.includes("--json"));
    process.exit(result.status === "error" ? 1 : 0);
  }
  if (args.includes("test")) {
    await cliTest(config);
    process.exit(0);
  }

  // Security checks at startup
  if (config.securityChecks) {
    const sandboxStatus = checkChromiumSandbox();
    if (!sandboxStatus.sandboxEnabled) {
      logger.warn(sandboxStatus.message);
    }
  }

  // Pre-warm the Shiki highlighter (loads WASM and grammars)
  try {
    logger.info("Pre-warming syntax highlighter...");
    await getHighlighter();
    logger.info("Syntax highlighter ready");
  } catch (err) {
    logger.warn("Failed to pre-warm syntax highlighter:", err);
  }

  if (args.includes("--http")) {
    const httpOpts = parseHttpOptions(args);
    console.error(ansiBold(banner()));
    console.error(ansiPri(`  v${VERSION}`));
    logger.info(`  Mode:     streamable-http on http://${httpOpts.host}:${httpOpts.port}/mcp`);
    logger.info(`  Auth:     ${httpOpts.token ? "Bearer token required" : "none (bind a trusted interface or set SNAPMCP_HTTP_TOKEN)"}`);
    logger.info(`  Output:   ${OUTPUT_DIR}`);
    await startHttpServer(createSnapServer, httpOpts);
    await closeBrowser();
    closeAuditLog();
    return;
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Brand-colored startup banner
  if (BRAND.ascii) {
    console.error(ansiBold(BRAND.ascii));
  } else {
    console.error(ansiBold(banner()));
  }
  const toolList = TOOL_CAPABILITIES.map((tool) => tool.name);
  console.error(ansiPri(`  v${VERSION}`));
  console.error(ansiSec(`  ${toolList.join(" · ")}`));
  logger.info(`  Mode:     stdio`);
  logger.info(`  Format:   ${config.format}${config.format === "jpeg" ? ` (q${config.quality})` : ""}`);
  logger.info(`  Output:   ${OUTPUT_DIR}`);
  logger.info(`  Theme:    ${config.theme}`);
  logger.info(`  GIF:      gifenc + fast-png · Documents: MD/HTML/PDF/PPTX/DOCX`);
  logger.info(`  Chrome:   ${config.windowChrome ? "on" : "off"} · Shadow: ${config.shadow} · Radius: ${config.borderRadius}px`);
  logger.info(`  Security: ${config.securityChecks ? "enabled" : "disabled"}`);
  logger.debug(`  Padding:  ${config.padding}px · Badge: ${config.badge} · Font: ${config.fontSize}`);

  process.on("SIGINT", async () => {
    await closeBrowser();
    closeAuditLog();
    process.exit(0);
  });
  process.on("SIGTERM", async () => {
    await closeBrowser();
    closeAuditLog();
    process.exit(0);
  });
  process.on("SIGHUP", async () => {
    await closeBrowser();
    closeAuditLog();
    process.exit(0);
  });
}

main().catch((err) => {
  logger.error("FATAL:", err);
  process.exit(1);
});
