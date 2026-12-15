/**
 * The public capture operations (terminal, code, browser, file,
 * Markdown, HTML, diff, diagram, PDF). Split out of renderer.ts; this
 * module composes templates (./templates.ts), themes (./themes.ts),
 * and screenshot primitives (./browser-session.ts).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { configForOutputPath, type SnapConfig } from "../config.js";
import {
  validateTerminalLines,
  validateCodeInput,
  validateMarkdownInput,
  validateDiffInput,
  validateHtmlInput,
  validateFileRead,
  validateUrlResolve,
  type FileReadPolicy,
} from "../security.js";
import { highlightCode } from "../highlighter.js";
import { markdownToSafeHtml } from "../synthetic.js";
import { framedTemplate, buildTerminalBody, buildDiffBody, addLineNumbers, documentTemplate, rawHtmlTemplate } from "./templates.js";
import { resolveTheme, type ThemeColors, type ScreenshotOptions } from "./themes.js";
import { screenshotHtml, screenshotPage, capturePdfInternal, type BrowserCaptureOptions } from "./browser-session.js";
import { TOOL_LIMITS } from "../capabilities.js";
export function ensureOutputDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function enforceCleanup(dir: string, maxFiles: number): void {
  if (maxFiles <= 0) return;
  try {
    const files = fs
      .readdirSync(dir)
      .filter((f) => /\.(png|jpe?g|gif|pdf)$/i.test(f))
      .map((f) => ({ name: f, time: fs.statSync(path.join(dir, f)).mtimeMs }))
      .sort((a, b) => a.time - b.time);

    if (files.length > maxFiles) {
      for (const f of files.slice(0, files.length - maxFiles)) {
        fs.unlinkSync(path.join(dir, f.name));
      }
    }
  } catch {
    // silently ignore cleanup errors
  }
}

/* ── File read policy builder ── */

function filePolicy(config: SnapConfig): FileReadPolicy {
  return { maxSize: config.maxFileSize, allowedPaths: config.allowedPaths };
}

/* ── Terminal color normalizer ── */

/**
 * Normalize terminal theme colors for consistent ANSI-compatible output.
 * Ensures all color values are proper 6-digit hex and applies brand-compatible
 * defaults for any missing ANSI color slots.
 */
function normalizeTerminalStyles(theme: ThemeColors): ThemeColors {
  const normalized = { ...theme };

  // Ensure every hex color is a full 6-digit value
  for (const key of Object.keys(normalized) as (keyof ThemeColors)[]) {
    const val = normalized[key];
    if (typeof val === 'string' && val.startsWith('#')) {
      if (val.length === 4) {
        const r = val[1], g = val[2], b = val[3];
        (normalized as Record<string, string>)[key] = `#${r}${r}${g}${g}${b}${b}`;
      }
    }
  }

  return normalized;
}

/* ── Public API ── */

/** Capture terminal-style screenshot from lines of text */
export async function captureTerminal(
  title: string,
  lines: string[],
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) validateTerminalLines(lines);
  const theme = resolveTheme(config);

  // Apply real terminal color overrides when available
  if (config.terminalColors) {
    const overrides = config.terminalColors;
    if (overrides.bg) theme.bg = overrides.bg;
    if (overrides.text) theme.text = overrides.text;
    if (overrides.green) theme.green = overrides.green;
    if (overrides.red) theme.red = overrides.red;
    if (overrides.blue) theme.blue = overrides.blue;
    if (overrides.yellow) theme.yellow = overrides.yellow;
    if (overrides.cyan) theme.cyan = overrides.cyan;
    if (overrides.gray) theme.gray = overrides.gray;
    if (overrides.orange) theme.orange = overrides.orange;
    if (overrides.font) theme.font = overrides.font;
    if (overrides.fontSize) theme.fontSize = overrides.fontSize;
  }

  const normalizedTheme = normalizeTerminalStyles(theme);
  const bodyHtml = buildTerminalBody(lines, normalizedTheme);

  const screenshotOpts: ScreenshotOptions = {
    windowChrome: config.windowChrome,
    shadow: config.shadow,
    borderRadius: config.borderRadius,
    padding: config.padding,
  };

  await screenshotHtml(framedTemplate(title, bodyHtml, normalizedTheme, config, screenshotOpts), outputPath, config);
  return outputPath;
}

/** Slice a 1-indexed, inclusive line range from source code. */
export function sliceCodeRange(
  code: string,
  startLine?: number,
  endLine?: number,
): { code: string; startLine: number } {
  if (startLine === undefined && endLine === undefined) {
    return { code, startLine: 1 };
  }

  const lines = code.split("\n");
  const start = startLine ?? 1;
  const end = endLine ?? lines.length;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) {
    throw new Error(`Invalid line range: ${start}-${end}`);
  }
  if (end > lines.length) {
    throw new Error(`Invalid line range: ${start}-${end} (code has ${lines.length} lines)`);
  }

  return {
    code: lines.slice(start - 1, end).join("\n"),
    startLine: start,
  };
}

/** Capture syntax-highlighted code screenshot */
export async function captureCode(
  code: string,
  lang: string,
  title: string,
  outputPath: string,
  config: SnapConfig,
  startLine?: number,
  endLine?: number,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) validateCodeInput(code);
  const theme = resolveTheme(config);
  const range = sliceCodeRange(code, startLine, endLine);
  const highlighted = await highlightCode(range.code, lang || "text", config.theme);

  // Add line numbers when an explicit range is requested.
  let bodyHtml = highlighted;
  if (startLine !== undefined || endLine !== undefined) {
    bodyHtml = addLineNumbers(highlighted, range.startLine, theme);
  }

  const screenshotOpts: ScreenshotOptions = {
    windowChrome: config.windowChrome,
    shadow: config.shadow,
    borderRadius: config.borderRadius,
    padding: config.padding,
  };

  await screenshotHtml(framedTemplate(title, bodyHtml, theme, config, screenshotOpts), outputPath, config);
  return outputPath;
}

/** Capture browser URL screenshot */
export async function captureBrowser(
  url: string,
  outputPath: string,
  fullPage: boolean,
  width: number,
  height: number,
  config: SnapConfig,
  options?: BrowserCaptureOptions,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  await validateUrlResolve(url, config.ssrfProtection);
  await screenshotPage(url, outputPath, fullPage, width, height, config, options);
  return outputPath;
}

/** Capture file content as code screenshot */
export async function captureFile(
  filePath: string,
  outputPath: string,
  config: SnapConfig,
  startLine?: number,
  endLine?: number,
  options?: { elicitedPath?: string },
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) {
    const policy = filePolicy(config);
    if (options?.elicitedPath) policy.elicitedPath = options.elicitedPath;
    validateFileRead(filePath, policy);
  }

  let readPath = filePath;
  if (config.securityChecks) {
    try { readPath = fs.realpathSync(filePath); } catch { /* keep original */ }
  }
  const code = fs.readFileSync(readPath, "utf-8");
  const ext = path.extname(filePath).slice(1).toLowerCase();
  const langMap: Record<string, string> = {
    py: "python", js: "javascript", ts: "typescript", tsx: "tsx", jsx: "jsx",
    sql: "sql", json: "json", yml: "yaml", md: "markdown", html: "html",
    css: "css", sh: "bash", bash: "bash", zsh: "bash", go: "go",
    c: "c", cpp: "cpp", cs: "csharp", java: "java", rb: "ruby",
    php: "php", rs: "rust", swift: "swift", kt: "kotlin", kts: "kotlin",
    toml: "toml", xml: "xml", txt: "text", dockerfile: "dockerfile",
    tf: "terraform", diff: "diff", patch: "diff",
  };
  const lang = langMap[ext] || "text";

  let displayTitle = path.basename(filePath);
  if (startLine !== undefined || endLine !== undefined) {
    const start = startLine ?? 1;
    const end = endLine ?? code.split("\n").length;
    // Validate before rendering so invalid ranges fail with a useful message.
    sliceCodeRange(code, start, end);
    displayTitle = `${path.basename(filePath)} (lines ${start}-${end})`;
  }

  return captureCode(code, lang, displayTitle, outputPath, config, startLine, endLine);
}

/** Capture markdown as a rendered document screenshot */
export async function captureMarkdown(
  markdown: string,
  title: string,
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) validateMarkdownInput(markdown);
  const theme = resolveTheme(config);
  const bodyHtml = await markdownToSafeHtml(markdown, title, config.theme);
  await screenshotHtml(documentTemplate(title, bodyHtml, theme), outputPath, config, ".document", 400);
  return outputPath;
}

/** Capture arbitrary HTML as a screenshot */
export async function captureHtml(
  html: string,
  _title: string,
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) validateHtmlInput(html);
  const theme = resolveTheme(config);
  await screenshotHtml(rawHtmlTemplate(html, theme), outputPath, config, "body", 400);
  return outputPath;
}

/** Capture a git diff with color-coded lines */
export async function captureDiff(
  diffText: string,
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (config.securityChecks) validateDiffInput(diffText);
  const theme = resolveTheme(config);

  const screenshotOpts: ScreenshotOptions = {
    windowChrome: config.windowChrome,
    shadow: config.shadow,
    borderRadius: config.borderRadius,
    padding: config.padding,
  };

  const bodyHtml = buildDiffBody(diffText, theme);
  await screenshotHtml(framedTemplate("diff", bodyHtml, theme, config, screenshotOpts), outputPath, config);
  return outputPath;
}


/* ── Mermaid diagram → screenshot (vendored runtime, offline) ── */

interface MermaidGlobal {
  initialize: (opts: Record<string, unknown>) => void;
  render: (id: string, text: string) => Promise<{ svg: string }>;
}

let mermaidSourceCache: string | undefined;

/**
 * Load the vendored Mermaid UMD bundle (assets/mermaid.min.js, MIT,
 * see assets/mermaid-LICENSE.txt). Vendoring keeps diagram rendering
 * offline and the install size predictable; `mermaid` as an npm
 * dependency would add ~131 MB to every install.
 */
function loadMermaidSource(): string {
  if (mermaidSourceCache) return mermaidSourceCache;
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../assets/mermaid.min.js"),
    path.resolve(here, "../../assets/mermaid.min.js"),
    path.resolve(process.cwd(), "assets/mermaid.min.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      mermaidSourceCache = fs.readFileSync(candidate, "utf-8");
      return mermaidSourceCache;
    }
  }
  throw new Error(
    "Vendored Mermaid runtime not found (assets/mermaid.min.js). Reinstall snapmcp or run from the repository checkout.",
  );
}

/**
 * Render Mermaid diagram code to PNG/JPEG. This is the only capture that
 * enables JavaScript, and only inside the isolated synthetic page: the
 * network guard still blocks every external request, the synthetic CSP
 * still applies to document content, and Mermaid runs with
 * securityLevel "strict" so diagram code cannot inject active content.
 * The library is injected as a classic script from the vendored bundle,
 * never loaded from the network; user diagram code is passed as data,
 * never embedded as page markup.
 */
export async function captureDiagram(
  code: string,
  outputPath: string,
  config: SnapConfig,
): Promise<string> {
  config = configForOutputPath(config, outputPath);
  if (code.length > TOOL_LIMITS.diagram.maxBytes) {
    throw new Error(`Diagram code exceeds ${TOOL_LIMITS.diagram.maxBytes} bytes`);
  }
  const libSource = loadMermaidSource();
  const theme = resolveTheme(config);
  const lightThemes = ["github-light", "catppuccin-latte", "rose-pine-dawn", "vitesse-light"];
  const mermaidTheme = lightThemes.includes(config.theme) ? "default" : "dark";
  const html =
    "<!doctype html><html><head><meta charset=\"utf-8\">" +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:\">" +
    "<style>body{margin:0;background:" + theme.bg + ";font-family:" + theme.font + "}" +
    "#diagram{padding:24px}#diagram svg{max-width:100%;height:auto;display:block}</style>" +
    "</head><body><div id=\"diagram\"></div></body></html>";
  await screenshotHtml(html, outputPath, config, "#diagram", 400, {
    allowJs: true,
    rawContent: true,
    prepare: async (page) => {
      // Script-element injection: the UMD bundle only initialises its
      // global correctly as a classic script (inspector evaluate fails).
      await page.addScriptTag({ content: libSource });
      const svg = await page.evaluate(
        async ({ source, mermaidTheme: selectedTheme }) => {
          const mermaid = (globalThis as unknown as { mermaid?: MermaidGlobal }).mermaid;
          if (!mermaid) throw new Error("Mermaid runtime did not load");
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: "strict",
            theme: selectedTheme,
            fontFamily: "inherit",
          });
          const rendered = await mermaid.render("snapmcp-diagram", source);
          return rendered.svg;
        },
        { source: code, mermaidTheme },
      );
      await page.evaluate((svgText: string) => {
        const target = document.querySelector("#diagram");
        if (!target) throw new Error("diagram container missing");
        target.innerHTML = svgText;
      }, svg);
    },
  });
  return outputPath;
}

/** Capture URL as PDF */
export async function capturePdf(
  url: string,
  outputPath: string,
  width: number,
  height: number,
  config: SnapConfig,
): Promise<string> {
  await validateUrlResolve(url, config.ssrfProtection);
  return capturePdfInternal(url, outputPath, width, height, config);
}

/** Run cleanup on output directory */
export function runCleanup(config: SnapConfig): void {
  enforceCleanup(config.outputDir, config.cleanupMax);
}
