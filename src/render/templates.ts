/**
 * HTML/CSS templates that turn capture content into framed documents.
 * Split out of renderer.ts; rendering primitives live in ./browser-session.ts.
 */
import type { SnapConfig } from "../config.js";
import type { ThemeColors, ScreenshotOptions } from "./themes.js";
import { escHtml, shadowCss } from "./themes.js";
export function framedTemplate(
  title: string,
  bodyHtml: string,
  theme: ThemeColors,
  config: SnapConfig,
  opts?: ScreenshotOptions,
): string {
  const hasChrome = opts?.windowChrome ?? config.windowChrome;
  const shadow = shadowCss(opts?.shadow ?? config.shadow);
  const br = opts?.borderRadius ?? config.borderRadius;
  const pad = opts?.padding ?? config.padding;
  const showBadge = config.badge;

  const windowChromeHtml = hasChrome
    ? `<div class="title-bar-glass"><div class="dots"><span class="dot red"></span><span class="dot yellow"></span><span class="dot green"></span></div><span class="title-text">${escHtml(title)}</span></div>`
    : "";

  const badgeHtml = showBadge
    ? `<div class="badge"><span class="badge-dot"></span>snapmcp</div>`
    : "";

  if (!hasChrome) {
    // minimal frame — no window chrome, just content
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:${theme.bg};font-family:${theme.font};font-size:${theme.fontSize};line-height:${theme.lineHeight};color:${theme.text};width:fit-content;padding:${pad}px}
pre{font-family:${theme.font};font-size:${theme.fontSize};line-height:${theme.lineHeight};margin:0;white-space:pre;tab-size:4}
.line{white-space:pre}
.line-num{font-size:inherit;font-family:inherit}
.empty-line{height:${theme.lineHeight}}
</style></head><body>
${bodyHtml}
</body></html>`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:${theme.bg};font-family:${theme.font};font-size:${theme.fontSize};line-height:${theme.lineHeight};color:${theme.text};width:fit-content}
.frame{background:${theme.bg};border-radius:${br}px;overflow:hidden;box-shadow:${shadow};width:fit-content;min-width:400px}
.title-bar-glass{background:linear-gradient(180deg,${theme.titleBg} 0%,${theme.bg} 100%);padding:10px 16px;display:flex;align-items:center;gap:10px;user-select:none;border-bottom:1px solid rgba(255,255,255,.06);position:relative;min-height:40px}
.title-bar-glass::after{content:'';position:absolute;inset:0;background:rgba(255,255,255,.03);pointer-events:none}
.dots{display:flex;gap:8px;flex-shrink:0}
.dot{width:12px;height:12px;border-radius:50%;display:inline-block;transition:filter .15s}
.dot.red{background:radial-gradient(circle at 35% 35%,#ff7b72,#ff5f57)}
.dot.yellow{background:radial-gradient(circle at 35% 35%,#ffd166,#ffbd2e)}
.dot.green{background:radial-gradient(circle at 35% 35%,#3ddc84,#28c93f)}
.title-text{color:${theme.gray};font-size:13px;margin-left:4px;white-space:nowrap;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;letter-spacing:.3px}
.body{padding:${pad}px ${pad}px ${pad}px;width:fit-content;min-width:100%}
pre{font-family:${theme.font};font-size:${theme.fontSize};line-height:${theme.lineHeight};margin:0;white-space:pre;tab-size:4}
.line{white-space:pre}
.line-num{font-size:inherit;font-family:inherit}
.empty-line{height:${theme.lineHeight}}
.badge{text-align:right;padding:4px 16px 8px;font-size:11px;color:${theme.gray};opacity:.35;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;letter-spacing:.5px;user-select:none;display:flex;align-items:center;justify-content:flex-end;gap:6px}
.badge-dot{width:6px;height:6px;border-radius:50%;background:linear-gradient(135deg,#00d4aa,#0099ff,#7c4dff);display:inline-block}
</style></head><body>
<div class="frame">${windowChromeHtml}<div class="body">${bodyHtml}</div>${badgeHtml}</div>
</body></html>`;
}

/* ── Terminal body builder ── */

export function renderPrompt(cmd: string, theme: ThemeColors, root = false): string {
  const user = root ? "root" : "user";
  const marker = root ? "#" : "$";
  return `<pre class="line"><span style="color:${theme.green}">${user}@host</span><span style="color:${theme.text}">:</span><span style="color:${theme.blue}">~</span><span style="color:${theme.text}">${marker} </span><span style="color:${theme.yellow}">${escHtml(cmd)}</span></pre>`;
}

export function colorizeOutputLine(text: string, theme: ThemeColors): string {
  if (!text.trim()) return `<div class="empty-line">&nbsp;</div>`;
  if (text.startsWith("===")) return `<pre class="line" style="color:${theme.yellow}">${escHtml(text)}</pre>`;
  if (text.includes("[OK]")) return `<pre class="line" style="color:${theme.green}">${escHtml(text)}</pre>`;
  if (/Error|ERROR|❌|FAIL/.test(text)) return `<pre class="line" style="color:${theme.red}">${escHtml(text)}</pre>`;
  if (/CREATE|INSERT|SELECT|UPDATE|DELETE/.test(text)) return `<pre class="line" style="color:${theme.yellow}">${escHtml(text)}</pre>`;
  if (text.startsWith("---")) return `<pre class="line" style="color:${theme.cyan}">${escHtml(text)}</pre>`;
  return `<pre class="line" style="color:${theme.text}">${escHtml(text)}</pre>`;
}

export function buildTerminalBody(lines: string[], theme: ThemeColors): string {
  return lines
    .map((line) => {
      if (line.startsWith("$ ")) return renderPrompt(line.slice(2), theme, false);
      if (line.startsWith("# ")) return renderPrompt(line.slice(2), theme, true);
      return colorizeOutputLine(line, theme);
    })
    .join("\n");
}

/* ── Diff body builder ── */

export function buildDiffBody(diffText: string, theme: ThemeColors): string {
  return diffText
    .split("\n")
    .map((line) => {
      if (!line.trim()) return `<div class="empty-line">&nbsp;</div>`;
      if (line.startsWith("diff --git")) return `<pre class="line" style="color:${theme.cyan};font-weight:bold">${escHtml(line)}</pre>`;
      if (line.startsWith("@@")) return `<pre class="line" style="color:${theme.cyan}">${escHtml(line)}</pre>`;
      if (line.startsWith("---") || line.startsWith("+++")) return `<pre class="line" style="color:${theme.gray}">${escHtml(line)}</pre>`;
      if (line.startsWith("+")) return `<pre class="line" style="color:${theme.green};background:rgba(${hexToRgb(theme.green)},0.15)">${escHtml(line)}</pre>`;
      if (line.startsWith("-")) return `<pre class="line" style="color:${theme.red};background:rgba(${hexToRgb(theme.red)},0.15)">${escHtml(line)}</pre>`;
      if (line.startsWith("index ")) return `<pre class="line" style="color:${theme.gray}">${escHtml(line)}</pre>`;
      return `<pre class="line" style="color:${theme.text}">${escHtml(line)}</pre>`;
    })
    .join("\n");
}

/** Naive hex → RGB for rgba() usage in backgrounds */
function hexToRgb(hex: string): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `${r},${g},${b}`;
}

/* ── Line number injector for Shiki output ── */

export function addLineNumbers(highlightedHtml: string, startLine: number, theme: ThemeColors): string {
  // Replace each <span class="line"> with a version that has a line number prefix
  let lineNum = startLine;
  return highlightedHtml.replace(
    /<span class="line">/g,
    () => `<span class="line"><span class="line-num" style="user-select:none;color:${theme.gray};opacity:0.5;display:inline-block;width:3em;text-align:right;padding-right:1.5em;border-right:1px solid ${theme.gray}33;margin-right:1em">${lineNum++}</span>`,
  );
}

/* ── Document template (for markdown) ── */

export function documentTemplate(title: string, bodyHtml: string, theme: ThemeColors): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:${theme.bg};color:${theme.text};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;font-size:16px;line-height:1.7;padding:40px;width:fit-content;min-width:400px}
.document{max-width:800px}
h1,h2,h3,h4{color:${theme.blue};margin:1.2em 0 .5em}
h1{font-size:1.8em;border-bottom:1px solid rgba(255,255,255,.1);padding-bottom:.3em}
h2{font-size:1.4em}
h3{font-size:1.2em}
p{margin:.8em 0}
ul,ol{margin:.5em 0;padding-left:1.5em}
li{margin:.3em 0}
code{background:${theme.titleBg};padding:2px 8px;border-radius:4px;font-family:${theme.font};font-size:.88em}
pre{margin:.8em 0;padding:14px 18px;background:${theme.titleBg};border-radius:6px;overflow-x:auto}
pre code{background:none;padding:0}
blockquote{border-left:4px solid ${theme.blue};padding-left:16px;margin:.8em 0;color:${theme.gray}}
table{border-collapse:collapse;margin:.8em 0;width:100%}
th,td{border:1px solid rgba(255,255,255,.12);padding:8px 14px;text-align:left}
th{background:${theme.titleBg};font-weight:600}
tr:nth-child(even){background:rgba(255,255,255,.03)}
hr{border:none;border-top:1px solid rgba(255,255,255,.1);margin:1.5em 0}
a{color:${theme.blue}}
img{max-width:100%;border-radius:6px}
</style></head><body>
<div class="document">${bodyHtml}</div>
</body></html>`;
}

/* ── Raw HTML wrapper ── */

export function rawHtmlTemplate(html: string, theme: ThemeColors): string {
  if (/<!DOCTYPE/i.test(html) || /<html/i.test(html)) return html;
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:${theme.bg};color:${theme.text};font-family:${theme.font};font-size:${theme.fontSize};line-height:${theme.lineHeight};padding:24px;width:fit-content}
</style></head><body>${html}</body></html>`;
}

/* ── Playwright browser singleton ── */

