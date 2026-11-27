import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { run } from "../src/ff.mjs";
import { makeVideo } from "./helpers.mjs";

const BIN = path.resolve("bin/vidreceita.mjs");

test("--remotion writes a skeleton whose shots add up to the video length", async () => {
  const { dir, file } = await makeVideo("r", [1, 2, 1]);
  const out = path.join(dir, "rm");
  await run("node", [BIN, file, "--out", path.join(dir, "o"), "--remotion", out]);
  const r = JSON.parse(fs.readFileSync(path.join(out, "src/recipe.json"), "utf8"));
  assert.equal(r.shots.length, 3);
  assert.equal(r.shots.reduce((t, s) => t + s.durationInFrames, 0), r.durationInFrames);
  assert.ok(Math.abs(r.durationInFrames - 120) <= 2);
  assert.ok(fs.existsSync(path.join(out, "src/Video.jsx")));
  await assert.rejects(run("node", [BIN, file, "--out", path.join(dir, "o"), "--remotion", out])); // never overwrites
});

test("MCP server lists tools and measures a video", async () => {
  const { file } = await makeVideo("m", [1, 1]);
  const p = spawn("node", [BIN, "mcp"]);
  const got = [];
  let buf = "";
  const done = new Promise((ok) => p.stdout.on("data", (d) => {
    buf += d;
    const lines = buf.split("\n"); buf = lines.pop();
    for (const l of lines) got.push(JSON.parse(l));
    if (got.length === 4) ok();
  }));
  const send = (m) => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
  send({ id: 1, method: "initialize", params: {} });
  send({ method: "notifications/initialized" });
  send({ id: 2, method: "tools/list" });
  send({ id: 3, method: "tools/call", params: { name: "measure", arguments: { video: file } } });
  send({ id: 4, method: "tools/call", params: { name: "measure", arguments: { video: "nope.mp4" } } });
  await done;
  p.kill();
  const byId = Object.fromEntries(got.map((m) => [m.id, m.result]));
  assert.equal(byId[1].serverInfo.name, "vidreceita");
  assert.deepEqual(byId[2].tools.map((t) => t.name), ["measure", "compare"]);
  assert.equal(JSON.parse(byId[3].content[0].text).shots.length, 2);
  assert.equal(byId[4].isError, true);
});
