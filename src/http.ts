/**
 * Optional Streamable HTTP transport for snapmcp.
 *
 * stdio stays the default transport (local clients, zero config). Passing
 * --http serves the same tools/prompts/resources over Streamable HTTP in
 * stateless mode (no session ids, one transport per request), which is the
 * shape remote/cloud MCP clients expect. Authentication is a single bearer
 * token (SNAPMCP_HTTP_TOKEN / --token) compared in constant time; without a
 * token the server binds to 127.0.0.1 by default and logs a warning.
 *
 * @module
 */

import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { timingSafeEqual } from "node:crypto";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

export interface HttpOptions {
  port: number;
  host: string;
  token?: string;
}

const DEFAULT_PORT = 3000;
const DEFAULT_HOST = "127.0.0.1";
const MAX_BODY_BYTES = 8_000_000;

function parsePort(value: string): number {
  const port = Number.parseInt(value, 10);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid HTTP port \"" + value + "\" (expected 1-65535)");
  }
  return port;
}

/**
 * Resolve HTTP options from CLI flags (--port/--host/--token, both
 * space and = forms) falling back to SNAPMCP_HTTP_* environment variables.
 */
export function parseHttpOptions(
  args: string[],
  env: NodeJS.ProcessEnv = process.env,
): HttpOptions {
  const flag = (name: string): string | undefined => {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === name) return args[i + 1];
      if (arg.startsWith(name + "=")) return arg.slice(name.length + 1);
    }
    return undefined;
  };
  const portRaw = flag("--port") ?? env.SNAPMCP_HTTP_PORT;
  const host = flag("--host") ?? env.SNAPMCP_HTTP_HOST ?? DEFAULT_HOST;
  const token = flag("--token") ?? env.SNAPMCP_HTTP_TOKEN;
  return {
    port: portRaw ? parsePort(portRaw) : DEFAULT_PORT,
    host: host.trim() || DEFAULT_HOST,
    token: token?.trim() ? token.trim() : undefined,
  };
}

/** Constant-time bearer check. With no token configured, every request passes. */
export function isAuthorized(
  authorization: string | undefined,
  token: string | undefined,
): boolean {
  if (!token) return true;
  const expected = "Bearer " + token;
  if (!authorization) return false;
  const a = Buffer.from(authorization);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    total += buffer.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error("Request body exceeds " + MAX_BODY_BYTES + " bytes");
    }
    chunks.push(buffer);
  }
  if (total === 0) return undefined;
  return JSON.parse(Buffer.concat(chunks).toString("utf-8")) as unknown;
}

/**
 * Serve the MCP server over Streamable HTTP until SIGINT/SIGTERM.
 * `createServer` is invoked per request (stateless mode): each request gets
 * a fresh McpServer wired to the shared capture configuration.
 */
export function startHttpServer(
  createServer: () => McpServer,
  options: HttpOptions,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const httpServer = createHttpServer(function (req, res) {
      void (async () => {
        const url = new URL(req.url ?? "/", "http://localhost");
        if (req.method === "GET" && url.pathname === "/healthz") {
          sendJson(res, 200, { status: "ok" });
          return;
        }
        if (url.pathname !== "/mcp") {
          sendJson(res, 404, { error: "not_found" });
          return;
        }
        if (!isAuthorized(req.headers.authorization, options.token)) {
          res.setHeader("WWW-Authenticate", "Bearer");
          sendJson(res, 401, { error: "unauthorized" });
          return;
        }
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        const server = createServer();
        try {
          await server.connect(transport);
          const body = req.method === "POST" ? await readJsonBody(req) : undefined;
          await transport.handleRequest(req, res, body);
        } catch (err) {
          if (!res.headersSent) {
            sendJson(res, 500, {
              error: "internal_error",
              message: err instanceof Error ? err.message : String(err),
            });
          }
        } finally {
          await transport.close().catch(() => undefined);
          await server.close().catch(() => undefined);
        }
      })();
    });
    httpServer.once("error", reject);
    httpServer.listen(options.port, options.host, () => {
      httpServer.removeListener("error", reject);
      const shutdown = () => httpServer.close(() => resolve());
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });
  });
}
