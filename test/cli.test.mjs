import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { run } from "../src/ff.mjs";
import { makeVideo } from "./helpers.mjs";

const BIN = path.resolve("bin/vidreceita.mjs");

test("CLI writes a self-contained HTML report", async () => {
  const { dir, file } = await makeVideo("c", [1, 1, 1]);
  const out = path.join(dir, "o");
  const { stdout } = await run("node", [BIN, file, "--out", out]);
  assert.match(stdout, /3 shots/);
  const html = fs.readFileSync(path.join(out, "report.html"), "utf8");
  assert.ok(html.includes("data:image/jpeg;base64,") && html.includes("Timeline"));
});

test("CLI compare writes advice and a report", async () => {
  const a = await makeVideo("d", [1, 1, 1, 1]);
  const b = await makeVideo("e", [3, 3]);
  const out = path.join(a.dir, "cmp");
  const { stdout } = await run("node", [BIN, "compare", a.file, b.file, "--out", out]);
  assert.match(stdout, /Similarity/);
  assert.ok(fs.existsSync(path.join(out, "compare.html")));
});
