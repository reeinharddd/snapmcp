/**
 * Unified configuration for snapmcp.
 * All options come from SNAPMCP_* environment variables with sensible defaults.
 */

import { detectTerminalTheme, detectTerminalColors, TerminalColors, terminalColorsToThemeOverrides } from './terminal.js';
import { SECURITY_DEFAULTS, TOOL_LIMITS } from './capabilities.js';

export type OutputFormat = "png" | "jpeg" | "webp";
export type ShadowLevel = "none" | "soft" | "medium" | "strong";

export interface SnapConfig {
  /** Output directory for generated files */
  outputDir: string;
  /** Image format: png (lossless) or jpeg (smaller, configurable quality) */
  format: OutputFormat;
  /** JPEG quality 1-100 (only applies when format=jpeg) */
  quality: number;
  /** Shiki theme name for syntax highlighting */
  theme: string;
  /** Font family for terminal/code/document captures */
  font: string;
  /** Font size for terminal/code/document captures */
  fontSize: string;
  /** Browser navigation timeout in milliseconds */
  timeout: number;
  /** Device pixel ratio (2 = retina) */
  deviceScale: number;
  /** Max files in output dir before auto-clean (0 = no limit) */
  cleanupMax: number;
  /** Minimum log level: error | warn | info | debug */
  logLevel: string;
  /** Allowed paths for capture_file (semicolon-separated, empty = deny-all) */
  allowedPaths: string[];
  /** Max file size for capture_file in bytes */
  maxFileSize: number;
  /** Enable startup security checks */
  securityChecks: boolean;
  /** SSRF protection opt-in (default: true — blocking enabled) */
  ssrfProtection: boolean;
  /* ── Visual options ── */
  /** Padding inside the capture viewport (px) */
  padding: number;
  /** Window drop-shadow level */
  shadow: ShadowLevel;
  /** Show macOS-style window chrome (traffic lights + title bar) */
  windowChrome: boolean;
  /** Border radius of the capture window (px) */
  borderRadius: number;
  /** Show subtle "snapmcp" badge in the footer */
  badge: boolean;
  /**
   * Also return the capture as an MCP image content block (default: false).
   * Path-only results keep agent context small; opting in lets vision-capable
   * clients QA the capture in the same turn at a real token cost.
   */
  returnImages: boolean;
  /* ── Browser options ── */
  /** Path to a custom Chrome/Chromium executable */
  chromeExecutable?: string;
  /** Playwright browser channel: chrome, chrome-beta, chrome-dev, chrome-canary, msedge, or chromium */
  chromeChannel?: string;
  /** Detected Chrome profile name/key, or an absolute user-data directory */
  chromeProfile?: string;
  /** Auto-detected terminal colors (overrides theme defaults) */
  terminalColors?: Partial<{
    bg: string;
    text: string;
    green: string;
    red: string;
    blue: string;
    yellow: string;
    cyan: string;
    gray: string;
    orange: string;
    font: string;
    fontSize: string;
  }>;
}

const DEFAULTS: SnapConfig = {
  outputDir: "./captures",
  format: "png",
  quality: 90,
  theme: "dark-plus",
  font: "'Ubuntu Mono', 'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
  fontSize: "14px",
  timeout: 30_000,
  deviceScale: 2,
  cleanupMax: 0,
  logLevel: "info",
  allowedPaths: [],
  maxFileSize: TOOL_LIMITS.file.maxBytes,
  securityChecks: SECURITY_DEFAULTS.securityChecks,
  ssrfProtection: SECURITY_DEFAULTS.ssrfProtection,
  padding: 32,
  shadow: "none",
  windowChrome: false,
  borderRadius: 0,
  badge: false,
  returnImages: false,
};

function validateTheme(theme: string): string {
  if (THEME_LIST.includes(theme as typeof THEME_LIST[number])) return theme;
  return detectTerminalTheme().theme;
}

export function loadConfig(): SnapConfig {
  const allowedPathsRaw = env("ALLOWED_PATHS", "");
  const config: SnapConfig = {
    outputDir: env("DIR", DEFAULTS.outputDir),
    format: parseOutputFormat(env("FORMAT", DEFAULTS.format)),
    quality: clamp(envInt("QUALITY", DEFAULTS.quality), 1, 100),
    theme: validateTheme(env("THEME", detectTerminalTheme().theme)),
    font: env("FONT", DEFAULTS.font),
    fontSize: env("FONT_SIZE", DEFAULTS.fontSize),
    timeout: Math.max(1000, envInt("TIMEOUT", DEFAULTS.timeout)),
    deviceScale: Math.max(1, envInt("DEVICE_SCALE", DEFAULTS.deviceScale)),
    cleanupMax: Math.max(0, envInt("CLEANUP_MAX", DEFAULTS.cleanupMax)),
    logLevel: env("LOG_LEVEL", DEFAULTS.logLevel),
    allowedPaths: allowedPathsRaw
      ? allowedPathsRaw.split(/[;,]/).map((p) => p.trim()).filter(Boolean)
      : [],
    maxFileSize: Math.max(1024, envInt("MAX_FILE_SIZE", DEFAULTS.maxFileSize)),
    securityChecks: envBool("SECURITY_CHECKS", DEFAULTS.securityChecks),
    ssrfProtection: envBool("SSRF_PROTECTION", DEFAULTS.ssrfProtection),
    padding: Math.max(0, envInt("PADDING", DEFAULTS.padding)),
    shadow: parseShadow(env("SHADOW", DEFAULTS.shadow)),
    windowChrome: envBool("WINDOW_CHROME", DEFAULTS.windowChrome),
    borderRadius: Math.max(0, Math.min(32, envInt("BORDER_RADIUS", DEFAULTS.borderRadius))),
    badge: envBool("BADGE", DEFAULTS.badge),
    returnImages: envBool("RETURN_IMAGES", DEFAULTS.returnImages),
    chromeExecutable: env("CHROME_EXECUTABLE", "") || undefined,
    chromeChannel: normalizeChromeChannel(env("CHROME_CHANNEL", "")),
    chromeProfile: env("CHROME_PROFILE", "") || undefined,
  };

  const terminalColors = detectTerminalColors();
  if (terminalColors) {
    config.terminalColors = terminalColorsToThemeOverrides(terminalColors);
  }

  return config;
}

export const THEME_LIST = [
  "dark-plus",
  "dracula",
  "github-dark",
  "github-dark-dimmed",
  "github-light",
  "monokai",
  "nord",
  "one-dark-pro",
  "one-light",
  "poimandres",
  "solarized-dark",
  "solarized-light",
  "vitesse-dark",
  "vitesse-light",
  "min-dark",
  "min-light",
  "tokyo-night",
  "ayu-dark",
  "ayu-light",
  "catppuccin-mocha",
  "catppuccin-latte",
  "rose-pine",
  "rose-pine-dawn",
  "rose-pine-moon",
  "slack-dark",
  "slack-ochin",
  "snazzy-light",
] as const;

/* ── Helpers ── */

function env(key: string, fallback: string): string {
  return process.env[`SNAPMCP_${key}`] ?? fallback;
}

function envInt(key: string, fallback: number): number {
  const v = process.env[`SNAPMCP_${key}`];
  if (v === undefined) return fallback;
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

function envBool(key: string, fallback: boolean): boolean {
  const v = process.env[`SNAPMCP_${key}`];
  if (v === undefined) return fallback;
  return v === "1" || v === "true" || v === "yes";
}

/** Normalize common channel aliases to channels supported by Playwright. */
function normalizeChromeChannel(value: string): string | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return undefined;
  if (normalized === "stable" || normalized === "chrome") return "chrome";
  if (normalized === "beta" || normalized === "chrome-beta") return "chrome-beta";
  if (normalized === "dev" || normalized === "chrome-dev") return "chrome-dev";
  if (normalized === "canary" || normalized === "chrome-canary") return "chrome-canary";
  if (normalized === "edge" || normalized === "msedge") return "msedge";
  if (normalized === "chromium") return "chromium";
  return undefined;
}

function parseOutputFormat(v: string): OutputFormat {
  const normalized = v.trim().toLowerCase();
  if (normalized === "jpeg" || normalized === "jpg") return "jpeg";
  if (normalized === "webp") return "webp";
  return "png";
}

function parseShadow(v: string): ShadowLevel {
  const map: Record<string, ShadowLevel> = {
    none: "none", soft: "soft", sm: "soft",
    medium: "medium", md: "medium",
    strong: "strong", lg: "strong",
  };
  return map[v.toLowerCase()] ?? "none";
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

/** File extension for the configured output format */
export function formatExt(format: OutputFormat): string {
  if (format === "jpeg") return "jpg";
  if (format === "webp") return "webp";
  return "png";
}

/**
 * Return a config whose output format matches an explicit file extension.
 * This keeps the bytes and the filename extension consistent when a caller
 * overrides the default output name.
 */
export function configForOutputPath(config: SnapConfig, outputPath: string): SnapConfig {
  const extension = outputPath.slice(outputPath.lastIndexOf(".")).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") {
    return { ...config, format: "jpeg" };
  }
  if (extension === ".webp") {
    return { ...config, format: "webp" };
  }
  if (extension === ".png") {
    return { ...config, format: "png" };
  }
  return config;
}
