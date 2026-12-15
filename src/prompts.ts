/**
 * MCP prompts for snapmcp.
 *
 * Prompts are reusable workflow templates the MCP client surfaces to the
 * user/model. Each definition is a pure builder (arguments in, message text
 * out) so the wording contract is unit-testable without a live server, and
 * registerPrompts() only adapts those builders to the SDK shape.
 *
 * @module
 */

import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export interface PromptArgs {
  [key: string]: string | undefined;
}

export interface PromptDefinition {
  name: string;
  title: string;
  description: string;
  argsSchema: Record<string, z.ZodType<string | undefined>>;
  build: (args: PromptArgs) => string;
}

const optionalArg = (description: string) =>
  z.string().max(500).optional().describe(description);

export const PROMPT_DEFINITIONS: PromptDefinition[] = [
  {
    name: "document_changes",
    title: "Document changes with visuals",
    description:
      "Produce a short visual change record for a commit range or working tree: diff capture, terminal evidence, and a captioned document.",
    argsSchema: {
      audience: optionalArg("Who the document is for (default: reviewers)"),
      focus: optionalArg("Optional focus, e.g. a subsystem, file, or behaviour (default: the whole change set)"),
    },
    build: ({ audience, focus }) =>
      "Create visual documentation for the current change set. " +
      "Audience: " + (audience ?? "reviewers") + ". Focus: " + (focus ?? "the whole change set") + ". " +
      "Steps: (1) inspect the change set with the host tools available to you (for example git diff / git log); " +
      "(2) capture_diff the unified diff; (3) capture_terminal the exact verification commands you ran; " +
      "(4) capture_code or capture_file the key changed snippets (respect SNAPMCP_ALLOWED_PATHS deny-all: when a file is not allowlisted, pass its text to capture_code instead); " +
      "(5) assemble the captures with capture_document (markdown for PRs, pdf or pptx/docx when a printable/editable deliverable is wanted). " +
      "Keep results token-efficient: rely on the returned saved paths and structured payloads, and only ask for inline images (returnImage) when you genuinely need to look at a capture.",
  },
  {
    name: "visual_qa",
    title: "Visual QA of a page",
    description:
      "Screenshot a public page full-page and inspect it for layout, responsiveness, and rendering problems; report findings with capture paths as evidence.",
    argsSchema: {
      url: z.string().url().describe("Public HTTP(S) URL to inspect"),
      selector: optionalArg("CSS selector of the element to capture in detail, in addition to the full page"),
    },
    build: ({ url, selector }) =>
      "Run a visual QA pass on " + url + ". " +
      "(1) capture_browser with fullPage=true at a desktop viewport; " +
      (selector
        ? "(2) capture_browser again with selector \"" + selector + "\" for a detailed element capture; "
        : "(2) if a region looks wrong, re-capture it with a selector or clip instead of guessing; ") +
      "(3) optionally capture at a mobile width (for example 390x844) to check responsiveness. " +
      "Inspect the captures when your client supports inline images (returnImage=true on a single capture at a time); otherwise read them from the saved paths with the host file tools. " +
      "Report concrete layout, overflow, contrast, or broken-resource findings and cite the capture path behind each one. Note that snapmcp never drives the page: no clicks, no form fills.",
  },
  {
    name: "tutorial_steps",
    title: "Step-by-step visual tutorial",
    description:
      "Turn a workflow into an ordered visual tutorial: terminal steps, highlighted code, an optional GIF/MP4 sequence, and a captioned guide document.",
    argsSchema: {
      topic: optionalArg("Tutorial topic or command/workflow to teach (default: the workflow already in context)"),
    },
    build: ({ topic }) =>
      "Build a visual tutorial for: " + (topic ?? "the workflow already in context") + ". " +
      "Plan the steps first, then use capture_sequence with ordered terminal and code steps (compileGif or compileVideo when motion helps); " +
      "finish with capture_document embedding every step with a caption, in markdown for a README/PR or pdf/pptx/docx when the deliverable must be printable/editable. " +
      "Prefer capture_batch for independent stills. Keep each capture small (line ranges, jpeg) unless print quality is required.",
  },
];

/** Names of every prompt this server exposes, in registration order. */
export const PROMPT_NAMES: readonly string[] = PROMPT_DEFINITIONS.map(
  (prompt) => prompt.name,
);

export function registerPrompts(server: McpServer): void {
  for (const prompt of PROMPT_DEFINITIONS) {
    server.registerPrompt(
      prompt.name,
      {
        title: prompt.title,
        description: prompt.description,
        argsSchema: prompt.argsSchema,
      },
      async (args: PromptArgs) => ({
        messages: [
          {
            role: "user" as const,
            content: { type: "text" as const, text: prompt.build(args ?? {}) },
          },
        ],
      }),
    );
  }
}
