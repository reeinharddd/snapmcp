import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { captureFile } from "../renderer.js";
import { SecurityError } from "../security.js";
import { imageOutputShape } from "../results.js";
import type { ToolDeps } from "./deps.js";

const ALLOWLIST_ERROR = /SNAPMCP_ALLOWED_PATHS|not in any allowed path/;

export function registerFileTool(server: McpServer, { outPath, ok, fail, config }: ToolDeps): void {
  server.registerTool(
    "capture_file",
    {
      title: "Capture a source file",
      description:
        "Read a file and generate a syntax-highlighted screenshot with automatic language detection from file extension. Supports 300+ bundled Shiki languages. Requires SNAPMCP_ALLOWED_PATHS to be set for security (deny-all by default); when the client supports MCP elicitation, an unlisted file can be approved for a one-time read of exactly that file. Maximum file size 5MB.",
      inputSchema: {
        filePath: z.string().min(1).describe("Absolute path to the file to capture. Must be within SNAPMCP_ALLOWED_PATHS allowlist. Symlinks are resolved to prevent traversal."),
        startLine: z.number().int().min(1).optional().describe("First line number to capture (1-indexed, inclusive). Use with endLine to capture a specific range."),
        endLine: z.number().int().min(1).optional().describe("Last line number to capture (1-indexed, inclusive). Must be >= startLine if both provided. Defaults to end of file."),
        returnImage: z.boolean().optional().describe("Also return the capture as an inline image content block so vision-capable clients can inspect it. Costs vision tokens (roughly width*height/750 per image); default false, or set SNAPMCP_RETURN_IMAGES=true. Refused above 8MB."),
        output: z.string().optional().describe("Output filename (default: auto-generated as 'file-<timestamp>.png' or '.jpeg' based on SNAPMCP_FORMAT). Include extension to override format."),
      },
      outputSchema: imageOutputShape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ filePath, startLine, endLine, output, returnImage }) => {
      try {
        const p = outPath("file", output);
        try {
          await captureFile(filePath, p, config, startLine, endLine);
        } catch (err) {
          // One-time elicitation: only for allowlist denials, only when the
          // client declared elicitation support, and only for this exact
          // file. Any decline, cancel, or client error rethrows the
          // original denial (fail closed, deny-all preserved).
          if (
            !config.securityChecks ||
            !(err instanceof SecurityError) ||
            !ALLOWLIST_ERROR.test(err.message)
          ) {
            throw err;
          }
          const clientCaps = server.server.getClientCapabilities?.();
          if (!clientCaps?.elicitation) throw err;
          let answer;
          try {
            answer = await server.server.elicitInput({
              mode: "form",
              message:
                "snapmcp blocked reading " + filePath + " because it is outside SNAPMCP_ALLOWED_PATHS. " +
                "Approve a one-time read of exactly this file for this capture? The approval applies only to this call and is not saved.",
              requestedSchema: {
                type: "object",
                properties: {
                  approve: {
                    type: "boolean",
                    title: "Approve one-time read",
                    description: "Allow snapmcp to read this exact file once for this capture.",
                  },
                },
                required: ["approve"],
              },
            });
          } catch {
            throw err;
          }
          const approved =
            answer.action === "accept" &&
            (answer.content as { approve?: unknown } | undefined)?.approve === true;
          if (!approved) throw err;
          await captureFile(filePath, p, config, startLine, endLine, {
            elicitedPath: filePath,
          });
        }
        return ok(p, { returnImage });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
