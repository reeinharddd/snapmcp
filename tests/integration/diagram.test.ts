import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadConfig } from "../../src/config.js";
import { captureDiagram } from "../../src/renderer.js";

describe("capture_diagram (vendored Mermaid)", () => {
  let dir: string;

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "snapmcp-diagram-"));
  });

  after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("renders a flowchart to a PNG artifact", { timeout: 60_000 }, async () => {
    const out = path.join(dir, "flow.png");
    const result = await captureDiagram(
      "flowchart TD\n  A[Start] --> B{Decision}\n  B -->|yes| C[Ship it]\n  B -->|no| D[Fix]\n",
      out,
      loadConfig(),
    );
    assert.equal(result, out);
    const bytes = fs.readFileSync(out);
    assert.deepEqual([...bytes.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47], "PNG signature");
    assert.ok(bytes.length > 2_000);
  });

  it("rejects invalid Mermaid instead of capturing an error page", { timeout: 60_000 }, async () => {
    await assert.rejects(
      captureDiagram("this is not valid mermaid @@@", path.join(dir, "bad.png"), loadConfig()),
      /diagram/i,
    );
  });
});
