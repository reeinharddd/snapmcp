import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createVideo, findFfmpeg } from "../../src/video.js";

const ffmpeg = findFfmpeg();

describe("capture_sequence video (ffmpeg)", () => {
  let dir: string;
  const frames: string[] = [];

  before(() => {
    if (!ffmpeg) return;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapmcp-video-"));
    for (const color of ["red", "blue"]) {
      const framePath = path.join(dir, color + ".png");
      const gen = spawnSync(ffmpeg, ["-y", "-f", "lavfi", "-i", "color=" + color + ":s=64x64:d=0.2", "-frames:v", "1", framePath], { encoding: "utf-8" });
      assert.equal(gen.status, 0, gen.stderr);
      frames.push(framePath);
    }
  });

  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("reports ffmpeg availability", () => {
    // Informational: CI images without ffmpeg exercise the skip path below.
    assert.ok(ffmpeg === null || typeof ffmpeg === "string");
  });

  it("compiles frames into a playable MP4", { skip: !ffmpeg }, () => {
    const out = path.join(dir, "sequence.mp4");
    const result = createVideo(frames.map((filePath) => ({ filePath, durationMs: 200 })), out);
    assert.equal(result, out);
    const bytes = fs.readFileSync(out);
    assert.ok(bytes.length > 1000, "MP4 should not be empty");
    assert.equal(bytes.subarray(4, 8).toString("utf-8"), "ftyp", "MP4 signature missing");
    assert.ok(!fs.existsSync(out + ".concat.txt") && !fs.readdirSync(dir).some((f) => f.endsWith(".concat.txt")), "concat list cleaned up");
  });

  it("refuses fewer than two frames", { skip: !ffmpeg }, () => {
    assert.throws(() => createVideo([{ filePath: frames[0], durationMs: 100 }], path.join(dir, "x.mp4")), /at least 2 frames/);
  });
});
