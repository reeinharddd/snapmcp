import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { captureBrowser } from "../renderer.js";
import { validateUrl, SecurityError } from "../security.js";
import { logger, AuditEventType } from "../logger.js";
import { TOOL_LIMITS } from "../capabilities.js";
import { imageOutputShape } from "../results.js";
import type { ToolDeps } from "./deps.js";

export function registerBrowserTool(server: McpServer, { outPath, ok, fail, config }: ToolDeps): void {
  server.registerTool(
    "capture_browser",
    {
      title: "Capture a web page",
      description:
        "Take a screenshot of an HTTP(S) URL using headless Chromium. Uses Playwright's bundled Chromium by default; set SNAPMCP_CHROME_EXECUTABLE or the experimental SNAPMCP_CHROME_PROFILE to opt into a system Chrome or persistent profile. Explicit profile mode can send profile cookies and session state to the target site. SSRF protection is enabled by default and blocks private/local targets. Supports full-page, viewport, CSS-selector, and clipped captures, plus waiting for a selector after load (SPAs).",
      inputSchema: {
        url: z.string().url().describe("URL to capture (http/https). Private and local IPv4/IPv6 targets, localhost variants, and hostnames resolving to private addresses are blocked when SSRF protection is enabled."),
        fullPage: z.boolean().default(false).describe("Capture the full scrollable page (true) or the viewport (false)."),
        width: z.number().int().min(TOOL_LIMITS.browser.minWidth).max(TOOL_LIMITS.browser.maxWidth).default(1280).describe(`Viewport width in pixels (${TOOL_LIMITS.browser.minWidth}-${TOOL_LIMITS.browser.maxWidth}).`),
        height: z.number().int().min(TOOL_LIMITS.browser.minHeight).max(TOOL_LIMITS.browser.maxHeight).default(800).describe(`Viewport height in pixels (${TOOL_LIMITS.browser.minHeight}-${TOOL_LIMITS.browser.maxHeight}).`),
        selector: z.string().min(1).max(TOOL_LIMITS.browser.maxSelectorLength).optional().describe("CSS selector to capture as an element screenshot (takes precedence over fullPage/clip)."),
        clip: z.object({ x: z.number().int().min(0).max(8192), y: z.number().int().min(0).max(8192), width: z.number().int().min(1).max(8192), height: z.number().int().min(1).max(8192) }).optional().describe("Clip rectangle in CSS pixels relative to the main frame origin. Implies a viewport (not full-page) capture."),
        waitFor: z.string().min(1).max(TOOL_LIMITS.browser.maxSelectorLength).optional().describe("Wait for this CSS selector to become visible after navigation, e.g. for SPAs that render after network idle."),
        waitTimeoutMs: z.number().int().min(0).max(TOOL_LIMITS.browser.maxWaitMs).optional().describe("Timeout for waitFor in milliseconds (default: SNAPMCP_TIMEOUT)."),
        returnImage: z.boolean().optional().describe("Also return the capture as an inline image content block so vision-capable clients can inspect it. Costs vision tokens (roughly width*height/750 per image); default false, or set SNAPMCP_RETURN_IMAGES=true. Refused above 8MB."),
        output: z.string().optional().describe("Output filename (default: auto-generated as 'browser-<timestamp>.png' or '.jpeg' based on SNAPMCP_FORMAT). Include extension to override format."),
      },
      outputSchema: imageOutputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ url, fullPage, width, height, output, selector, clip, waitFor, waitTimeoutMs, returnImage }) => {
      try {
        if (config.securityChecks) validateUrl(url, config.ssrfProtection);
        const p = outPath("browser", output);
        await captureBrowser(url, p, fullPage, width, height, config, { selector, clip, waitFor, waitTimeoutMs });
        logger.audit({ event: AuditEventType.CaptureBrowser, severity: "info", detail: `URL: ${url}`, source: "capture_browser" });
        return ok(p, { returnImage });
      } catch (e) {
        if (e instanceof SecurityError) {
          logger.audit({ event: "ssrf_block", severity: "warn", detail: `blocked URL: ${url}`, source: "capture_browser" });
        }
        return fail(e);
      }
    },
  );
}
