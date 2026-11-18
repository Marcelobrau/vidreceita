import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { measure } from "../src/measure.mjs";
import { makeVideo } from "./helpers.mjs";

test("detects cuts and shot lengths", async () => {
  const { dir, file } = await makeVideo("a", [1, 2, 1]);
  const m = await measure(file, path.join(dir, "out"));
  assert.equal(m.shots.length, 3);
  assert.equal(m.cuts.length, 2);
  assert.ok(Math.abs(m.durationS - 4) < 0.2);
  assert.equal(m.orientation, "vertical");
  assert.ok(Math.abs(m.cuts[0] - 1) < 0.1 && Math.abs(m.cuts[1] - 3) < 0.1);
  assert.ok(m.hook.length >= 5 && m.shots.every((s) => s.frame));
});

test("a single shot reports no cuts", async () => {
  const { dir, file } = await makeVideo("b", [3]);
  const m = await measure(file, path.join(dir, "out"));
  assert.equal(m.noCutsDetected, true);
  assert.equal(m.cuts.length, 0);
});
