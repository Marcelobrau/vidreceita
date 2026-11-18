// OPTIONAL step: a vision model reads the frames and writes the "recipe". Requires the Claude Code CLI (`claude`) on PATH.
// Everything else in vidreceita works offline without it.
import fs from "node:fs";
import path from "node:path";
import { run } from "./ff.mjs";

const roles = ["hook", "context", "proof", "twist", "offer", "call-to-action", "breather", "signature"];
const obj = (required, properties) => ({ type: "object", additionalProperties: false, required, properties });
const str = { type: "string" }, strs = { type: "array", items: str };
export const SCHEMA = obj(["summary", "hook", "structure", "whyItWorks", "recipe", "doNotCopy", "uncertainties"], {
  summary: str,
  hook: obj(["whatHappens", "technique", "score"], { whatHappens: str, technique: str, score: { type: "integer" } }),
  structure: { type: "array", items: obj(["fromS", "toS", "role", "what"], { fromS: { type: "number" }, toS: { type: "number" }, role: { type: "string", enum: roles }, what: str }) },
  whyItWorks: strs,
  recipe: obj(["scenes", "totalS", "avgShotS", "rules"], { scenes: { type: "integer" }, totalS: { type: "number" }, avgShotS: { type: "number" }, rules: strs }),
  doNotCopy: strs, uncertainties: strs,
});

export async function claudeAvailable() { try { await run("claude", ["--version"]); return true; } catch { return false; } }

/** @returns the structured recipe object */
export async function readWithAI(measures, dir, { lang = "en", note = "", model = process.env.VIDRECEITA_MODEL || "sonnet" } = {}) {
  const system = `You are a video editing director. You receive reliable ffmpeg measurements and key frames of a REFERENCE video and return the "recipe": the technique behind it, so someone can make their own video at the same level with their own material.
Rules: open the frames with the Read tool (frames/hook-*.jpg and frames/shot-*.jpg). Describe only what you SEE and what the measurements SHOW; anything you cannot know goes in "uncertainties" (still frames cannot show animation or transitions; sound comes only from the measurements). Describe TECHNIQUE, never copy: brand, faces, on-screen text and music of the original go in "doNotCopy". Be concrete, short sentences, no empty praise. Mobile first. Write in this language: ${lang}.`;
  const slim = { ...measures, audio: measures.audio && { ...measures.audio, beats: undefined }, framesDir: undefined };
  const prompt = `MEASUREMENTS:\n${JSON.stringify(slim, null, 1)}\n\n${note ? `WHAT THE USER WANTS TO LEARN: ${note}\n\n` : ""}Frames directory: ${dir}`;
  const { stdout } = await run("claude", ["-p", prompt, "--output-format", "json", "--json-schema", JSON.stringify(SCHEMA), "--system-prompt", system,
    "--model", model, "--tools", "Read", "--allowedTools", "Read", "--no-session-persistence", "--max-turns", "20"],
    { cwd: dir, timeout: 9 * 60 * 1000, maxBuffer: 32 * 1048576 });
  const out = JSON.parse(stdout);
  if (out.is_error || !out.structured_output) throw new Error("the model did not finish: " + String(out.result || out.subtype || "").slice(0, 200));
  fs.writeFileSync(path.join(dir, "recipe.json"), JSON.stringify(out.structured_output, null, 1));
  return out.structured_output;
}
