import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { loadConfig } from "../src/config.js";
import { validateFileRead, SecurityError } from "../src/security.js";
import { artifactResult, failureResult, type ToolResult } from "../src/results.js";
import { registerFileTool } from "../src/tools/file.js";
import type { ToolDeps } from "../src/tools/deps.js";

type CaptureFileHandler = (args: Record<string, unknown>) => Promise<ToolResult>;

describe("capture_file elicitation (one-call approval)", () => {
  let dir: string;
  let sourceFile: string;
  let otherFile: string;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapmcp-elicit-"));
    sourceFile = path.join(dir, "app.ts");
    otherFile = path.join(dir, "other.ts");
    fs.writeFileSync(sourceFile, "export const answer = 42;\n");
    fs.writeFileSync(otherFile, "export const secret = true;\n");
  });

  after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("validateFileRead: elicitedPath approves exactly that file despite deny-all", () => {
    const policy = { maxSize: 1_000_000, allowedPaths: [] as string[] };
    assert.throws(() => validateFileRead(sourceFile, policy), SecurityError);
    validateFileRead(sourceFile, { ...policy, elicitedPath: sourceFile });
    assert.throws(
      () => validateFileRead(otherFile, { ...policy, elicitedPath: sourceFile }),
      SecurityError,
    );
  });

  it("validateFileRead: elicited approval still enforces the size limit", () => {
    assert.throws(
      () => validateFileRead(sourceFile, { maxSize: 4, allowedPaths: [], elicitedPath: sourceFile }),
      /size/i,
    );
  });

  function makeHandler(elicitInput: (params: unknown) => Promise<unknown>, withCaps: boolean) {
    let handler: CaptureFileHandler | undefined;
    const fakeServer = {
      registerTool: (_name: string, _cfg: unknown, cb: CaptureFileHandler) => {
        handler = cb;
      },
      server: {
        getClientCapabilities: () => (withCaps ? { elicitation: {} } : {}),
        elicitInput,
      },
    };
    const base = loadConfig();
    const deps: ToolDeps = {
      outPath: (_prefix, name) => path.join(dir, name ?? "out.png"),
      ok: (p) => artifactResult(p),
      fail: (e) => failureResult(e),
      config: { ...base, allowedPaths: [], securityChecks: true, outputDir: dir },
    };
    registerFileTool(fakeServer as unknown as McpServer, deps);
    assert.ok(handler);
    return handler;
  }

  it("fails closed without elicitation support and never asks", async () => {
    let calls = 0;
    const handler = makeHandler(async () => { calls += 1; return { action: "accept", content: { approve: true } }; }, false);
    const result = await handler({ filePath: sourceFile });
    assert.equal(result.isError, true);
    assert.equal(calls, 0);
  });

  it("fails closed when the user declines", async () => {
    let askedAbout = "";
    const handler = makeHandler(async (params) => {
      askedAbout = (params as { message: string }).message;
      return { action: "decline", content: {} };
    }, true);
    const result = await handler({ filePath: sourceFile });
    assert.equal(result.isError, true);
    assert.match(askedAbout, /app\.ts/);
  });

  it("fails closed when elicitation itself errors", async () => {
    const handler = makeHandler(async () => { throw new Error("client does not support elicitation"); }, true);
    const result = await handler({ filePath: sourceFile });
    assert.equal(result.isError, true);
  });

  it("captures after an explicit one-time approval", { timeout: 30_000 }, async () => {
    const outName = "approved.png";
    const handler = makeHandler(async () => ({ action: "accept", content: { approve: true } }), true);
    const result = await handler({ filePath: sourceFile, output: outName });
    assert.notEqual(result.isError, true, JSON.stringify(result.content));
    assert.ok(fs.existsSync(path.join(dir, outName)));
  });
});
