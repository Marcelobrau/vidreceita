import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/compare.mjs";

const base = { file: "x", durationS: 20, avgShotS: 2, cutsPer10s: 5, firstCutS: 1, orientation: "vertical", audio: { lufs: -14, bpm: 120, cutsOnBeatPct: 60 } };

test("identical videos score 100% and need no changes", () => {
  const c = compare(base, base);
  assert.equal(c.score, 100);
  assert.match(c.advice[0], /close to the reference/);
});

test("slower edit and quiet audio produce specific advice", () => {
  const c = compare({ ...base, cutsPer10s: 2, avgShotS: 5, audio: { ...base.audio, lufs: -24 } }, base);
  assert.ok(c.score < 100);
  assert.ok(c.advice.some((a) => /slower/.test(a)));
  assert.ok(c.advice.some((a) => /quieter/.test(a)));
});
