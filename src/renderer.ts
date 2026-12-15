/**
 * snapmcp renderer — public entry point (re-export barrel).
 *
 * Implementation split (issue #77):
 *  - ./render/themes.ts         palettes, shadow/escape helpers
 *  - ./render/templates.ts      framed/document/raw HTML templates
 *  - ./render/browser-session.ts browser lifecycle, guards, screenshot primitives
 *  - ./render/captures.ts       the public capture operations
 *
 * This module re-exports the public surface so existing imports from
 * "./renderer.js" / "../renderer.js" keep working unchanged.
 */

export type { ThemeColors, ScreenshotOptions } from "./render/themes.js";
export {
  type PageScreenshotOptions,
  type BrowserCaptureOptions,
  getBrowser,
  getPersistentContext,
  closeBrowser,
  captureHtmlToPdf,
} from "./render/browser-session.js";
export {
  ensureOutputDir,
  captureTerminal,
  sliceCodeRange,
  captureCode,
  captureBrowser,
  captureFile,
  captureMarkdown,
  captureHtml,
  captureDiff,
  captureDiagram,
  capturePdf,
  runCleanup,
} from "./render/captures.js";
