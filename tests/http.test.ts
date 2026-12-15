import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isAuthorized, parseHttpOptions } from "../src/http.js";

describe("HTTP transport options", () => {
  it("defaults to localhost:3000 without auth", () => {
    const opts = parseHttpOptions([], {});
    assert.equal(opts.port, 3000);
    assert.equal(opts.host, "127.0.0.1");
    assert.equal(opts.token, undefined);
  });

  it("reads SNAPMCP_HTTP_* environment variables", () => {
    const opts = parseHttpOptions([], {
      SNAPMCP_HTTP_PORT: "8080",
      SNAPMCP_HTTP_HOST: "0.0.0.0",
      SNAPMCP_HTTP_TOKEN: " s3cret ",
    });
    assert.equal(opts.port, 8080);
    assert.equal(opts.host, "0.0.0.0");
    assert.equal(opts.token, "s3cret");
  });

  it("CLI flags win over the environment, in both spellings", () => {
    const env = { SNAPMCP_HTTP_PORT: "8080" };
    assert.equal(parseHttpOptions(["--port", "9000"], env).port, 9000);
    assert.equal(parseHttpOptions(["--port=9001"], env).port, 9001);
    assert.equal(parseHttpOptions(["--host", "::1"], {}).host, "::1");
    assert.equal(parseHttpOptions(["--token=abc"], {}).token, "abc");
  });

  it("rejects invalid ports", () => {
    assert.throws(() => parseHttpOptions(["--port", "0"]));
    assert.throws(() => parseHttpOptions(["--port", "70000"], {}));
    assert.throws(() => parseHttpOptions(["--port", "abc"], {}));
  });

  it("authorizes bearer tokens in constant time and passes through when unset", () => {
    assert.equal(isAuthorized(undefined, undefined), true);
    assert.equal(isAuthorized("Bearer x", undefined), true);
    assert.equal(isAuthorized("Bearer s3cret", "s3cret"), true);
    assert.equal(isAuthorized("Bearer wrong", "s3cret"), false);
    assert.equal(isAuthorized(undefined, "s3cret"), false);
    assert.equal(isAuthorized("s3cret", "s3cret"), false);
    assert.equal(isAuthorized("Bearer s3cret-but-longer", "s3cret"), false);
  });
});
