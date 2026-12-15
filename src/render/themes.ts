/**
 * Theme palettes and small CSS/HTML helpers for the renderer.
 *
 * Split out of renderer.ts (see that module's re-export barrel); the
 * 27 built-in themes live here as data, template code in ./templates.ts.
 */
import type { SnapConfig } from "../config.js";

export interface ThemeColors {
  bg: string;
  titleBg: string;
  text: string;
  green: string;
  blue: string;
  yellow: string;
  orange: string;
  red: string;
  gray: string;
  cyan: string;
  font: string;
  fontSize: string;
  lineHeight: string;
}

/**
 * Visual rendering options for framedTemplate.
 * Controls chrome decorations independently of SnapConfig.
 */
export interface ScreenshotOptions {
  windowChrome: boolean;
  shadow: string;
  borderRadius: number;
  padding: number;
}

/**
 * Type-safe options for Playwright page.screenshot() calls.
 * Replaces raw `Record<string, unknown>` + `as any` pattern.
 */
const THEMES: Record<string, ThemeColors> = {
  /* ── Default / Classic ── */
  "dark-plus": {
    bg: "#1e1e1e", titleBg: "#121212", text: "#d4d4d4",
    green: "#4ec947", blue: "#569cd6", yellow: "#dcdcaa",
    orange: "#ce9178", red: "#f44747", gray: "#808080", cyan: "#4ec9b0",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "github-dark": {
    bg: "#0d1117", titleBg: "#161b22", text: "#c9d1d9",
    green: "#3fb950", blue: "#58a6ff", yellow: "#d29922",
    orange: "#db6d28", red: "#f85149", gray: "#8b949e", cyan: "#39c5cf",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "github-dark-dimmed": {
    bg: "#22272e", titleBg: "#1c2128", text: "#adbac7",
    green: "#57ab5a", blue: "#539bf5", yellow: "#c69026",
    orange: "#cc6b2c", red: "#e5534b", gray: "#768390", cyan: "#39c5cf",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "github-light": {
    bg: "#ffffff", titleBg: "#f6f8fa", text: "#24292f",
    green: "#1a7f37", blue: "#0969da", yellow: "#9a6700",
    orange: "#bd561d", red: "#cf222e", gray: "#656d76", cyan: "#0550ae",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  monokai: {
    bg: "#272822", titleBg: "#1e1f1c", text: "#f8f8f2",
    green: "#a6e22e", blue: "#66d9ef", yellow: "#e6db74",
    orange: "#fd971f", red: "#f92672", gray: "#75715e", cyan: "#a1efe4",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  nord: {
    bg: "#2e3440", titleBg: "#242933", text: "#d8dee9",
    green: "#a3be8c", blue: "#81a1c1", yellow: "#ebcb8b",
    orange: "#d08770", red: "#bf616a", gray: "#616e88", cyan: "#88c0d0",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "solarized-dark": {
    bg: "#002b36", titleBg: "#001e26", text: "#839496",
    green: "#859900", blue: "#268bd2", yellow: "#b58900",
    orange: "#cb4b16", red: "#dc322f", gray: "#586e75", cyan: "#2aa198",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "solarized-light": {
    bg: "#fdf6e3", titleBg: "#eee8d5", text: "#657b83",
    green: "#859900", blue: "#268bd2", yellow: "#b58900",
    orange: "#cb4b16", red: "#dc322f", gray: "#93a1a1", cyan: "#2aa198",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Dracula ── */
  dracula: {
    bg: "#282a36", titleBg: "#1e1f29", text: "#f8f8f2",
    green: "#50fa7b", blue: "#8be9fd", yellow: "#f1fa8c",
    orange: "#ffb86c", red: "#ff5555", gray: "#6272a4", cyan: "#8be9fd",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── One Dark Pro ── */
  "one-dark-pro": {
    bg: "#282c34", titleBg: "#21252b", text: "#abb2bf",
    green: "#98c379", blue: "#61afef", yellow: "#e5c07b",
    orange: "#d19a66", red: "#e06c75", gray: "#5c6370", cyan: "#56b6c2",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "one-light": {
    bg: "#fafafa", titleBg: "#f0f0f0", text: "#383a42",
    green: "#50a14f", blue: "#4078f2", yellow: "#c18401",
    orange: "#d19a66", red: "#e45649", gray: "#a0a1a7", cyan: "#0184bc",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Tokyo Night ── */
  "tokyo-night": {
    bg: "#1a1b26", titleBg: "#14151e", text: "#a9b1d6",
    green: "#73daca", blue: "#7aa2f7", yellow: "#e0af68",
    orange: "#ff9e64", red: "#f7768e", gray: "#565f89", cyan: "#7dcfff",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Catppuccin ── */
  "catppuccin-mocha": {
    bg: "#1e1e2e", titleBg: "#181825", text: "#cdd6f4",
    green: "#a6e3a1", blue: "#89b4fa", yellow: "#f9e2af",
    orange: "#fab387", red: "#f38ba8", gray: "#6c7086", cyan: "#94e2d5",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "catppuccin-latte": {
    bg: "#eff1f5", titleBg: "#e6e9ef", text: "#4c4f69",
    green: "#40a02b", blue: "#1e66f5", yellow: "#df8e1d",
    orange: "#fe640b", red: "#d20f39", gray: "#9ca0b0", cyan: "#04a5e5",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Ayu ── */
  "ayu-dark": {
    bg: "#0a0e14", titleBg: "#0d1017", text: "#b3b1ad",
    green: "#c2d94c", blue: "#53bdfa", yellow: "#ffe6b3",
    orange: "#ff8f40", red: "#f07178", gray: "#5c6773", cyan: "#95e6cb",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "ayu-light": {
    bg: "#fafafa", titleBg: "#f3f3f3", text: "#5c6166",
    green: "#86b300", blue: "#36a3d9", yellow: "#f2ae49",
    orange: "#fa8d3e", red: "#f07178", gray: "#a6a6a6", cyan: "#4cbf99",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Vitesse ── */
  "vitesse-dark": {
    bg: "#121212", titleBg: "#1a1a1a", text: "#dbd7ca",
    green: "#4e9a06", blue: "#4c9a91", yellow: "#c8a96e",
    orange: "#ce8d47", red: "#c55848", gray: "#7a7a7a", cyan: "#4c9a91",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "vitesse-light": {
    bg: "#ffffff", titleBg: "#f5f5f5", text: "#393a34",
    green: "#1e754e", blue: "#296aa3", yellow: "#9a6b3a",
    orange: "#b8652a", red: "#c84838", gray: "#999999", cyan: "#296aa3",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Min ── */
  "min-dark": {
    bg: "#1f1f1f", titleBg: "#2a2a2a", text: "#b2b2b2",
    green: "#7ec699", blue: "#8cc7f0", yellow: "#d4c96e",
    orange: "#d49a6a", red: "#f07070", gray: "#777777", cyan: "#8cc7f0",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "min-light": {
    bg: "#ffffff", titleBg: "#f0f0f0", text: "#333333",
    green: "#4a8c5c", blue: "#4078c0", yellow: "#9a6b3a",
    orange: "#a05a2c", red: "#c0392b", gray: "#999999", cyan: "#4078c0",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Poimandres ── */
  poimandres: {
    bg: "#1b1e28", titleBg: "#141620", text: "#e4f0fb",
    green: "#5de4c7", blue: "#89ddff", yellow: "#f8f8f2",
    orange: "#d4bfff", red: "#d0679d", gray: "#767c9d", cyan: "#89ddff",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Rose Pine ── */
  "rose-pine": {
    bg: "#191724", titleBg: "#13111e", text: "#e0def4",
    green: "#31748f", blue: "#9ccfd8", yellow: "#f6c177",
    orange: "#ebbcba", red: "#eb6f92", gray: "#6e6a86", cyan: "#c4a7e7",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "rose-pine-moon": {
    bg: "#232136", titleBg: "#1c1a29", text: "#e0def4",
    green: "#3e8fb0", blue: "#9ccfd8", yellow: "#f6c177",
    orange: "#ea9a97", red: "#eb6f92", gray: "#6e6a86", cyan: "#c4a7e7",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "rose-pine-dawn": {
    bg: "#faf4ed", titleBg: "#f0e9e1", text: "#575279",
    green: "#286983", blue: "#56949f", yellow: "#ea9d34",
    orange: "#d7827e", red: "#b4637a", gray: "#9893a5", cyan: "#907aa9",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Slack themes ── */
  "slack-dark": {
    bg: "#1a1d21", titleBg: "#131518", text: "#d1d2d3",
    green: "#6ec97c", blue: "#6eb1e0", yellow: "#e5a639",
    orange: "#e5894a", red: "#e35d5d", gray: "#696c70", cyan: "#6ec9c9",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
  "slack-ochin": {
    bg: "#1a1d23", titleBg: "#14171c", text: "#b7bcc8",
    green: "#7ec699", blue: "#7aa2f7", yellow: "#e5c07b",
    orange: "#d19a66", red: "#e55555", gray: "#606570", cyan: "#56b6c2",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },

  /* ── Snazzy Light ── */
  "snazzy-light": {
    bg: "#fafafa", titleBg: "#f0f0f0", text: "#282a36",
    green: "#50ad6a", blue: "#268bd2", yellow: "#b58900",
    orange: "#cb4b16", red: "#e05555", gray: "#a0a0a0", cyan: "#2aa198",
    font: "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace",
    fontSize: "14px", lineHeight: "1.6",
  },
};

const DEFAULT_THEME = "dark-plus";

const DEFAULT_FONT = "'Ubuntu Mono','Cascadia Code','JetBrains Mono','Fira Code','Consolas',monospace";

export function resolveTheme(config: SnapConfig): ThemeColors {
  const theme = { ...(THEMES[config.theme] ?? THEMES[DEFAULT_THEME]!) };
  // Allow user font override via SNAPMCP_FONT
  if (config.font && config.font !== DEFAULT_FONT) {
    theme.font = config.font;
  }
  return theme;
}

/* ── Shadow CSS map ── */

export function shadowCss(level: string): string {
  switch (level) {
    case "none":   return "none";
    case "medium": return "0 8px 48px rgba(0,0,0,.45)";
    case "strong": return "0 16px 72px rgba(0,0,0,.6)";
    default:       return "0 4px 24px rgba(0,0,0,.3)"; // soft
  }
}

/* ── HTML helpers ── */

export function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/* ── Window frame template (glass design) ── */

