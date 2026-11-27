#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { measure } from "../src/measure.mjs";
import { renderReport, renderCompare } from "../src/report.mjs";
import { compare } from "../src/compare.mjs";
import { ffmpegAvailable } from "../src/ff.mjs";
import { readWithAI, claudeAvailable } from "../src/ai.mjs";
import { exportRemotion } from "../src/remotion.mjs";
import { serve } from "../src/mcp.mjs";

const HELP = `vidreceita — find out how a video was made

Usage
  vidreceita <video>                      measure + HTML report (offline, free)
  vidreceita <video> --ai [--lang pt]     also write the "recipe" with a vision model (needs the Claude Code CLI)
  vidreceita compare <yours> <reference>  your video vs a reference, with plain-language advice
  vidreceita mcp                          MCP server over stdio (tools: measure, compare)

Options
  --out <dir>      output folder (default: <video>.vidreceita)
  --note "<text>"  what you want to learn from this video (used with --ai)
  --lang <code>    language of the AI text (default: en)
  --json           print the measurements as JSON
  --remotion <dir> also write a Remotion project skeleton with the same shots
  --open           open the report in your browser
  -h, --help       this help

Environment
  FFMPEG                    path to ffmpeg (otherwise ffmpeg-static or PATH)
  VIDRECEITA_CUT_THRESHOLD  scene-cut sensitivity, default 0.3 (lower = more cuts)`;

const argv = process.argv.slice(2);
const flag = (n) => argv.includes(n);
const val = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const pos = argv.filter((a, i) => !a.startsWith("-") && !["--out", "--note", "--lang", "--remotion"].includes(argv[i - 1]));
const open = (f) => flag("--open") && execFile(process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open", [f], () => {});
const outFor = (v) => path.resolve(val("--out") || v.replace(/\.[^.]+$/, "") + ".vidreceita");
const check = (f) => { if (!f || !fs.existsSync(f)) { console.error(`file not found: ${f}\n\n${HELP}`); process.exit(1); } };

if (flag("-h") || flag("--help") || !pos.length) { console.log(HELP); process.exit(pos.length ? 0 : 1); }
if (!(await ffmpegAvailable())) { console.error("ffmpeg not found. Install it (https://ffmpeg.org) or set FFMPEG=/path/to/ffmpeg."); process.exit(1); }

try {
  if (pos[0] === "mcp") {
    serve(process.stdin, process.stdout, JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url))).version);
  } else if (pos[0] === "compare") {
    const [, a, b] = pos; check(a); check(b);
    const base = path.resolve(val("--out") || "vidreceita-compare");
    const [ma, mb] = [await measure(a, path.join(base, "yours")), await measure(b, path.join(base, "reference"))];
    const c = compare(ma, mb);
    fs.writeFileSync(path.join(base, "compare.json"), JSON.stringify({ yours: { ...ma, audio: ma.audio && { ...ma.audio, beats: undefined } }, reference: { ...mb, audio: mb.audio && { ...mb.audio, beats: undefined } }, ...c }, null, 1));
    const html = path.join(base, "compare.html"); fs.writeFileSync(html, renderCompare(ma, mb, c));
    console.log(`Similarity: ${c.score}%\n` + c.advice.map((x) => `• ${x}`).join("\n") + `\n\nReport: ${html}`); open(html);
  } else {
    const video = pos[0]; check(video);
    const out = outFor(video), m = await measure(video, out);
    let ai = null;
    if (flag("--ai")) {
      if (!(await claudeAvailable())) console.error("--ai needs the Claude Code CLI (`claude`) on PATH; continuing with measurements only.");
      else { console.error("reading frames with the model (about 1–2 min)…"); ai = await readWithAI(m, out, { lang: val("--lang") || "en", note: val("--note") || "" }); }
    }
    const html = path.join(out, "report.html"); fs.writeFileSync(html, renderReport(m, ai));
    if (flag("--json")) console.log(JSON.stringify({ ...m, audio: m.audio && { ...m.audio, beats: undefined } }, null, 1));
    else console.log(`${m.file}: ${m.durationS}s, ${m.shots.length} shots (avg ${m.avgShotS}s, ${m.cutsPer10s} cuts/10s)` + (m.audio?.bpm ? `, ~${m.audio.bpm} bpm` : "") + (m.audio?.lufs != null ? `, ${m.audio.lufs} LUFS` : "") + `\nReport: ${html}`);
    if (flag("--remotion")) {
      const dir = val("--remotion");
      if (!dir || dir.startsWith("-")) throw new Error("--remotion needs a folder name");
      exportRemotion(m, path.resolve(dir));
      console.error(`Remotion skeleton: ${path.resolve(dir)}  (cd there, npm install, npm run dev)`);
    }
    open(html);
  }
} catch (e) { console.error("error:", e.message); process.exit(1); }
