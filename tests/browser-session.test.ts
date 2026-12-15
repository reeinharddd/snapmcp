import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../src/config.js";
import { getBrowser, closeBrowser } from "../src/renderer.js";

describe("getBrowser launch-config cache", () => {
  after(async () => {
    await closeBrowser();
  });

  it("relaunches when the executable changes instead of reusing the cached browser", { timeout: 30_000 }, async () => {
    const base = loadConfig();
    const first = await getBrowser(base);
    assert.ok(first);
    // Same config: same cached instance.
    const again = await getBrowser(base);
    assert.equal(again, first);
    // Changed executable: must relaunch (and therefore reject on a bogus path)
    // rather than silently handing back the cached browser.
    await assert.rejects(
      () => getBrowser({ ...base, chromeExecutable: "/nonexistent/chrome-binary" }),
      /executable|chromium|playwright|launch/i,
    );
    // A failed launch clears the cache: the good config works again.
    const recovered = await getBrowser(base);
    assert.ok(recovered);
  });
});
