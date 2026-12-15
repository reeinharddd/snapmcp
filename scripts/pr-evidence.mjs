#!/usr/bin/env node
/**
 * Minimal MCP stdio client used by the reusable GitHub Action (action.yml).
 * Captures terminal lines (and optionally a diff) through a locally spawned
 * snapmcp server and prints the saved artifact paths, appending them to
 * $GITHUB_STEP_SUMMARY when present.
 *
 * Usage:
 *   node pr-evidence.mjs --lines-file lines.txt [--diff-file diff.txt]
 *                        [--title "CI evidence"] [--dry-run]
 *   --server-cmd "snapmcp"   server command (default: snapmcp on PATH)
 */
import { spawn } from "node:child_process";
import fs from "node:fs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const linesFile = flag("--lines-file", "");
const diffFile = flag("--diff-file", "");
const title = flag("--title", "CI evidence");
const serverCmd = flag("--server-cmd", "snapmcp");
const dryRun = args.includes("--dry-run");

if (!linesFile || !fs.existsSync(linesFile)) {
  console.error("--lines-file <path> is required and must exist");
  process.exit(1);
}
const lines = fs.readFileSync(linesFile, "utf-8").split("\n");
const diff = diffFile && fs.existsSync(diffFile) ? fs.readFileSync(diffFile, "utf-8") : "";

const calls = [
  { name: "capture_terminal", arguments: { title, lines: lines.slice(0, 200) } },
];
if (diff.trim()) {
  calls.push({ name: "capture_diff", arguments: { diff: diff.slice(0, 500000) } });
}

if (dryRun) {
  console.log(JSON.stringify({ serverCmd, calls }, null, 2));
  process.exit(0);
}

const proc = spawn(serverCmd, [], { stdio: ["pipe", "pipe", "inherit"] });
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

const saved = [];
try {
  await send("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "snapmcp-pr-evidence", version: "1.0.0" },
  });
  proc.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  for (const call of calls) {
    const res = await send("tools/call", call);
    const text = res.result?.content?.map((c) => c.text ?? "").join("\n") ?? JSON.stringify(res.error ?? {});
    console.log(text);
    if (res.result?.isError) throw new Error("snapmcp tool failed: " + call.name);
    const structuredPath = res.result?.structuredContent?.path;
    if (structuredPath) saved.push(structuredPath);
  }
} finally {
  proc.kill("SIGTERM");
}

const summary = ["", "## snapmcp evidence", "", ...saved.map((p) => "- `" + p + "`")].join("\n");
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + "\n");
}
