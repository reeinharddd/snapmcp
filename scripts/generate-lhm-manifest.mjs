#!/usr/bin/env node
/**
 * Regenerate lhm.plugin.json (LobeHub Marketplace manifest) from the
 * running built server. Run `npm run build` first, then this script.
 *
 * The committed manifest must describe the shipped server exactly: the
 * integration drift guard (tests/integration/lhm-manifest.test.ts) compares
 * every tool name, description, input schema, and output schema against the
 * live tools/list response and fails CI when they diverge.
 *
 * Usage: node scripts/generate-lhm-manifest.mjs
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MANIFEST_PATH = path.join(ROOT, "lhm.plugin.json");
const SERVER_ENTRY = path.join(ROOT, "dist", "index.js");

if (!fs.existsSync(SERVER_ENTRY)) {
  console.error("dist/index.js not found. Run `npm run build` first.");
  process.exit(1);
}

const proc = spawn("node", [SERVER_ENTRY], {
  cwd: ROOT,
  env: { ...process.env, SNAPMCP_LOG_LEVEL: "error" },
  stdio: ["pipe", "pipe", "pipe"],
});

let buffer = "";
let nextId = 0;
const pending = new Map();
proc.stdout.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try { msg = JSON.parse(line); } catch { continue; }
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});

function send(method, params) {
  const id = ++nextId;
  const promise = new Promise((resolve) => pending.set(id, resolve));
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  return promise;
}

function notify(method) {
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n");
}

try {
  await send("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "generate-lhm-manifest", version: "1.0.0" },
  });
  notify("notifications/initialized");
  const toolsRes = await send("tools/list");
  const promptsRes = await send("prompts/list");
  const tools = toolsRes.result?.tools ?? [];
  const prompts = promptsRes.result?.prompts ?? [];
  if (tools.length === 0) throw new Error("tools/list returned no tools");

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf-8"));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf-8"));
  manifest.tools = tools;
  manifest.prompts = prompts;
  manifest.version = pkg.version;
  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(sorted, null, 2) + "\n", "utf-8");
  console.log(`Updated ${MANIFEST_PATH}: ${tools.length} tools, ${prompts.length} prompts (v${pkg.version})`);
} finally {
  proc.kill("SIGTERM");
}
