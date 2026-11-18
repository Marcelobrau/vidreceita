import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run, FFMPEG } from "../src/ff.mjs";

/** Makes a vertical test video of solid-colour shots (lengths in seconds) with a tone. */
export async function makeVideo(name, lengths, colors = ["red", "blue", "green", "yellow", "purple", "orange"]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vidreceita-"));
  const file = path.join(dir, name + ".mp4");
  const inputs = lengths.flatMap((l, i) => ["-f", "lavfi", "-i", `color=c=${colors[i % colors.length]}:s=270x480:d=${l}:r=30`]);
  const concat = lengths.map((_, i) => `[${i}:v]`).join("") + `concat=n=${lengths.length}:v=1:a=0[v]`;
  const total = lengths.reduce((a, b) => a + b, 0);
  await run(FFMPEG, ["-v", "error", "-y", ...inputs, "-f", "lavfi", "-i", `sine=f=440:d=${total}`, "-filter_complex", concat, "-map", "[v]", "-map", `${lengths.length}:a`, "-pix_fmt", "yuv420p", "-shortest", file]);
  return { dir, file };
}
