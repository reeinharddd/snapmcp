import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { captureDiagram } from "../renderer.js";
import { TOOL_LIMITS } from "../capabilities.js";
import { imageOutputShape } from "../results.js";
import type { ToolDeps } from "./deps.js";

export function registerDiagramTool(server: McpServer, { outPath, ok, fail, config }: ToolDeps): void {
  server.registerTool(
    "capture_diagram",
    {
      title: "Capture a Mermaid diagram",
      description:
        "Render Mermaid diagram code (flowchart, sequenceDiagram, stateDiagram, erDiagram, gantt, and other layouts) as a PNG/JPEG image using the vendored Mermaid 11.12.2 runtime. Rendering runs offline in an isolated page with the network blocked and Mermaid securityLevel strict; only this capture enables JavaScript. Standalone tool: diagrams are not part of capture_batch/capture_sequence/capture_document composites.",
      inputSchema: {
        code: z.string().min(1).max(TOOL_LIMITS.diagram.maxBytes).describe(`Mermaid diagram source code. Maximum ${TOOL_LIMITS.diagram.maxBytes / 1_000}KB. Click directives and interactive bindings are inert under strict security level.`),
        returnImage: z.boolean().optional().describe("Also return the capture as an inline image content block so vision-capable clients can inspect it. Costs vision tokens (roughly width*height/750 per image); default false, or set SNAPMCP_RETURN_IMAGES=true. Refused above 8MB."),
        output: z.string().optional().describe("Output filename (default: auto-generated as 'diagram-<timestamp>.png' or '.jpeg' based on SNAPMCP_FORMAT). Include extension to override format."),
      },
      outputSchema: imageOutputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ code, output, returnImage }) => {
      try {
        const p = outPath("diagram", output);
        await captureDiagram(code, p, config);
        return ok(p, { returnImage });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
