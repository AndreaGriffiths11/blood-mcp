#!/usr/bin/env node
// Exposes the stdio server over Streamable HTTP so the official conformance suite
// (@modelcontextprotocol/conformance, which only speaks HTTP) can drive it.
//
//   node bridge.mjs --era modern --port 3000 -- /path/to/blood-mcp
//   node bridge.mjs --era legacy --port 3001 -- /path/to/blood-mcp
//
// The bridge owns only what the Streamable HTTP binding defines and stdio does not:
// HTTP status codes for JSON-RPC errors, the Mcp-Method / MCP-Protocol-Version header
// checks (HeaderMismatch, -32020), and, in legacy mode, the Mcp-Session-Id lifecycle
// (delegated to the TypeScript SDK's StreamableHTTPServerTransport). Every JSON-RPC
// message body is passed to the binary unchanged and every response comes from it.

import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const era = opt("--era", "modern");
const port = Number(opt("--port", "3000"));
const dash = args.indexOf("--");
const command = dash >= 0 ? args.slice(dash + 1) : ["./blood-mcp"];

const startServer = () => {
  const child = spawn(command[0], command.slice(1), { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout });
  return { child, lines };
};

// Streamable HTTP maps JSON-RPC error codes onto HTTP statuses
// (spec 2026-07-28, basic/transports/streamable-http).
const statusFor = (msg) => {
  const code = msg?.error?.code;
  if (code === -32601) return 404;
  if (code === -32602 || code === -32020 || code === -32021 || code === -32022) return 400;
  return 200;
};

const readBody = (req) =>
  new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => resolve(data));
  });

if (era === "modern") {
  // The modern revision is stateless: one server process serves every request.
  const { child, lines } = startServer();
  child.on("exit", (code) => {
    console.error(`bridge: server exited with ${code}`);
    process.exit(code ?? 1);
  });
  const pending = new Map();
  lines.on("line", (line) => {
    if (!line.trim()) return;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      console.error("bridge: non-JSON line from server:", line);
      return;
    }
    const key = JSON.stringify(msg.id ?? null);
    const waiter = pending.get(key);
    if (waiter) {
      pending.delete(key);
      waiter(msg);
    }
  });

  const headerError = (id, message) => ({
    jsonrpc: "2.0",
    id,
    error: { code: -32020, message },
  });

  createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(body === undefined ? "" : JSON.stringify(body));
    };
    if (req.method !== "POST") return send(405, { error: "POST only" });
    const raw = await readBody(req);
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return send(400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
    const id = msg?.id ?? null;
    const metaVersion = msg?.params?._meta?.["io.modelcontextprotocol/protocolVersion"];
    const headerVersion = req.headers["mcp-protocol-version"];
    if (typeof metaVersion === "string" && headerVersion !== metaVersion) {
      return send(400, headerError(id, "MCP-Protocol-Version header does not match _meta"));
    }
    const headerMethod = req.headers["mcp-method"];
    if (headerMethod !== undefined && msg?.method !== undefined && headerMethod !== msg.method) {
      return send(400, headerError(id, "Mcp-Method header does not match the request method"));
    }
    if (msg && msg.id === undefined) {
      child.stdin.write(raw.replace(/\n/g, "") + "\n");
      return send(202);
    }
    const reply = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        pending.delete(JSON.stringify(id));
        resolve(null);
      }, 10000);
      pending.set(JSON.stringify(id), (m) => {
        clearTimeout(timer);
        resolve(m);
      });
      child.stdin.write(raw.replace(/\n/g, "") + "\n");
    });
    if (!reply) return send(504, { jsonrpc: "2.0", id, error: { code: -32000, message: "bridge timeout" } });
    send(statusFor(reply), reply);
  }).listen(port, "127.0.0.1", () => console.error(`bridge(modern): http://127.0.0.1:${port}/mcp`));
} else {
  const { StreamableHTTPServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/streamableHttp.js"
  );
  const { randomUUID } = await import("node:crypto");
  // Legacy revisions are session-based: each `initialize` opens a session, and each session
  // gets its own transport and its own server process, exactly as a stdio host would.
  const sessions = new Map();
  const openSession = async () => {
    const { child, lines } = startServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => sessions.set(id, { transport, child }),
      onsessionclosed: (id) => {
        sessions.delete(id);
        child.stdin.end();
      },
    });
    lines.on("line", (line) => {
      if (!line.trim()) return;
      try {
        transport.send(JSON.parse(line));
      } catch (e) {
        console.error("bridge: could not relay server line:", line, e);
      }
    });
    transport.onmessage = (msg) => {
      child.stdin.write(JSON.stringify(msg) + "\n");
    };
    transport.onclose = () => child.stdin.end();
    await transport.start();
    return transport;
  };
  createServer(async (req, res) => {
    const raw = req.method === "POST" ? await readBody(req) : undefined;
    let parsed;
    if (raw !== undefined) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = undefined;
      }
    }
    const sessionId = req.headers["mcp-session-id"];
    const existing = sessionId ? sessions.get(sessionId) : undefined;
    if (existing) {
      return existing.transport.handleRequest(req, res, parsed);
    }
    const isInitialize = parsed && !Array.isArray(parsed) && parsed.method === "initialize";
    if (req.method === "POST" && !sessionId && isInitialize) {
      const transport = await openSession();
      return transport.handleRequest(req, res, parsed);
    }
    res.writeHead(sessionId ? 404 : 400, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32000, message: sessionId ? "Session not found" : "Bad Request: no valid session" } }));
  }).listen(port, "127.0.0.1", () => console.error(`bridge(legacy): http://127.0.0.1:${port}/mcp`));
}
