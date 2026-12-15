import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig, formatExt, configForOutputPath } from "../src/config.js";
import { describeFile } from "../src/results.js";
import { captureTerminal } from "../src/renderer.js";

describe("WebP output format", () => {
  let dir: string;
  let savedEnv: string | undefined;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapmcp-webp-"));
    savedEnv = process.env.SNAPMCP_FORMAT;
  });

  after(() => {
    if (savedEnv === undefined) delete process.env.SNAPMCP_FORMAT;
    else process.env.SNAPMCP_FORMAT = savedEnv;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("parses SNAPMCP_FORMAT=webp and maps extensions consistently", () => {
    process.env.SNAPMCP_FORMAT = "webp";
    const config = loadConfig();
    assert.equal(config.format, "webp");
    assert.equal(formatExt("webp"), "webp");
    assert.equal(formatExt("jpeg"), "jpg");
    assert.equal(configForOutputPath(config, "shot.WEBP").format, "webp");
    assert.equal(configForOutputPath(config, "shot.png").format, "png");
  });

  it("falls back to png for unknown formats", () => {
    process.env.SNAPMCP_FORMAT = "avif";
    assert.equal(loadConfig().format, "png");
  });

  it("describeFile reports the webp format from the extension", () => {
    const fake = path.join(dir, "fake.webp");
    fs.writeFileSync(fake, Buffer.from("RIFF....WEBPVP8 "));
    assert.equal(describeFile(fake).format, "webp");
  });

  it("capture_terminal writes a real WebP file", { timeout: 30_000 }, async () => {
    delete process.env.SNAPMCP_FORMAT;
    const base = loadConfig();
    const out = path.join(dir, "terminal.webp");
    await captureTerminal("bash", ["$ echo webp", "webp"], out, { ...base, format: "webp" });
    const bytes = fs.readFileSync(out);
    assert.equal(bytes.subarray(0, 4).toString("utf-8"), "RIFF");
    assert.equal(bytes.subarray(8, 12).toString("utf-8"), "WEBP");
    assert.ok(bytes.length > 500);
  });
});
