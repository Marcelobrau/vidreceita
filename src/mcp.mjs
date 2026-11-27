// Minimal MCP server over stdio (newline-delimited JSON-RPC), no dependencies.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline";
import { measure } from "./measure.mjs";
import { compare } from "./compare.mjs";

const str = (description) => ({ type: "string", description });
const TOOLS = [
  { name: "measure", description: "Measure a local video: cuts, shot lengths, beats, tempo, loudness, hook frames.",
    inputSchema: { type: "object", properties: { video: str("path to the video file"), outDir: str("where to write frames (default: a temp folder)") }, required: ["video"] } },
  { name: "compare", description: "Compare your video with a reference video and get advice on what to change.",
    inputSchema: { type: "object", properties: { yours: str("path to your video"), reference: str("path to the reference video") }, required: ["yours", "reference"] } },
];

const slim = (m) => ({ ...m, audio: m.audio && { ...m.audio, beats: undefined } });
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vidreceita-mcp-"));
const must = (f) => { if (typeof f !== "string" || !fs.existsSync(f)) throw new Error(`file not found: ${f}`); return f; };

async function call(name, a = {}) {
  if (name === "measure") return slim(await measure(must(a.video), a.outDir || temp()));
  const yours = must(a.yours), reference = must(a.reference), base = temp();
  const m = await measure(yours, path.join(base, "yours")), r = await measure(reference, path.join(base, "reference"));
  return compare(m, r);
}

export function serve(input = process.stdin, output = process.stdout, version = "0.0.0") {
  const send = (msg) => output.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");
  readline.createInterface({ input, crlfDelay: Infinity }).on("line", async (line) => {
    if (!line.trim()) return;
    let req;
    try { req = JSON.parse(line); } catch { return send({ id: null, error: { code: -32700, message: "parse error" } }); }
    const { id, method, params } = req;
    if (id === undefined) return; // notifications need no answer
    if (method === "initialize") return send({ id, result: { protocolVersion: params?.protocolVersion || "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "vidreceita", version } } });
    if (method === "ping") return send({ id, result: {} });
    if (method === "tools/list") return send({ id, result: { tools: TOOLS } });
    if (method === "tools/call") {
      if (!TOOLS.some((t) => t.name === params?.name)) return send({ id, error: { code: -32602, message: `unknown tool: ${params?.name}` } });
      try { return send({ id, result: { content: [{ type: "text", text: JSON.stringify(await call(params.name, params.arguments)) }] } }); }
      catch (e) { return send({ id, result: { isError: true, content: [{ type: "text", text: e.message }] } }); }
    }
    send({ id, error: { code: -32601, message: `method not found: ${method}` } });
  });
}
