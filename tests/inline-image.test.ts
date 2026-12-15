import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { artifactResult, imageContentForPath, MAX_INLINE_IMAGE_BYTES } from "../src/results.js";

// 1x1 transparent PNG
const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");

describe("inline image results (opt-in)", () => {
  let dir: string;
  let pngPath: string;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapmcp-inline-"));
    pngPath = path.join(dir, "tiny.png");
    fs.writeFileSync(pngPath, PNG_1X1);
  });

  after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("reads a PNG artifact as an image content block", () => {
    const content = imageContentForPath(pngPath);
    assert.equal(content.type, "image");
    assert.equal(content.mimeType, "image/png");
    assert.equal(content.data, PNG_1X1.toString("base64"));
  });

  it("is path-only by default: no image block, no imageReturned flag", () => {
    const result = artifactResult(pngPath);
    assert.equal(result.content.length, 1);
    assert.equal(result.content[0].type, "text");
    assert.equal(result.structuredContent?.imageReturned, undefined);
  });

  it("appends the image block and flags imageReturned when opted in", () => {
    const result = artifactResult(pngPath, {}, undefined, { includeImage: true });
    assert.equal(result.content.length, 2);
    assert.equal(result.content[1].type, "image");
    assert.equal(result.structuredContent?.imageReturned, true);
    assert.ok(String(result.structuredContent?.path).endsWith("tiny.png"));
  });

  it("refuses inline returns above the byte cap", () => {
    const bigPath = path.join(dir, "big.png");
    fs.writeFileSync(bigPath, "");
    fs.truncateSync(bigPath, MAX_INLINE_IMAGE_BYTES + 1);
    assert.throws(() => imageContentForPath(bigPath), /Inline image return refused/);
  });

  it("refuses non-raster artifacts", () => {
    const pdfPath = path.join(dir, "doc.pdf");
    fs.writeFileSync(pdfPath, "%PDF-1.4 fake");
    assert.throws(() => imageContentForPath(pdfPath), /only supports PNG\/JPEG/);
  });
});
