// Generates two synthetic demo videos (no third-party content) and the reports in examples/.
// Run: node examples/make-demo.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { run, FFMPEG } from "../src/ff.mjs";
import { measure } from "../src/measure.mjs";
import { compare } from "../src/compare.mjs";
import { renderReport, renderCompare } from "../src/report.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), tmp = path.join(here, ".demo-tmp");
fs.mkdirSync(tmp, { recursive: true });
const sources = ["testsrc2", "mandelbrot", "gradients", "life=s=270x480:mold=10:r=20:ratio=0.1:death_color=#C83232:life_color=#00ff00", "rgbtestsrc", "smptebars"];

async function make(name, lengths, bpm) {
  const inputs = lengths.flatMap((l, i) => { const s = sources[i % sources.length]; return ["-f", "lavfi", "-i", (s.includes("=") ? s + `,scale=270:480` : `${s}=s=270x480:r=30`) + `,trim=duration=${l},setpts=PTS-STARTPTS`]; });
  const total = lengths.reduce((a, b) => a + b, 0), beat = 60 / bpm;
  const concat = lengths.map((_, i) => `[${i}:v]fps=30,format=yuv420p[v${i}]`).join(";") + ";" + lengths.map((_, i) => `[v${i}]`).join("") + `concat=n=${lengths.length}:v=1:a=0[v]`;
  const file = path.join(tmp, name + ".mp4");
  // a kick-like pulse on every beat
  await run(FFMPEG, ["-v", "error", "-y", ...inputs, "-f", "lavfi", "-i", `aevalsrc='0.9*sin(2*PI*80*t)*exp(-14*mod(t,${beat}))':d=${total}:s=44100`,
    "-filter_complex", concat, "-map", "[v]", "-map", `${lengths.length}:a`, "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", file]);
  return file;
}
const yours = await make("yours", [6, 7, 6], 70), ref = await make("reference", [1.6, 1.4, 2, 1.5, 1.6, 1.4, 1.8, 1.7, 1.5, 1.5], 120);
const [a, b] = [await measure(yours, path.join(here, "demo-yours")), await measure(ref, path.join(here, "demo-reference"))];
fs.writeFileSync(path.join(here, "demo-report.html"), renderReport(b));
fs.writeFileSync(path.join(here, "demo-compare.html"), renderCompare(a, b, compare(a, b)));
fs.rmSync(tmp, { recursive: true, force: true });
for (const d of ["demo-yours", "demo-reference"]) fs.rmSync(path.join(here, d), { recursive: true, force: true });
console.log("wrote examples/demo-report.html and examples/demo-compare.html");
