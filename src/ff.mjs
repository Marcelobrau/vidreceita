// ffmpeg helpers. Zero runtime dependencies: uses $FFMPEG, then ffmpeg-static (if installed), then ffmpeg on PATH.
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createRequire } from "node:module";

export const run = promisify(execFile);
export const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

function locate() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try { return createRequire(import.meta.url)("ffmpeg-static") || "ffmpeg"; } catch { return "ffmpeg"; }
}
export const FFMPEG = locate();

export async function ffmpegAvailable() {
  try { await run(FFMPEG, ["-version"]); return true; } catch { return false; }
}

/** ffmpeg writes everything to stderr and exits non-zero with `-f null`; return the text either way. */
export async function ffText(args) {
  try { const r = await run(FFMPEG, ["-hide_banner", "-nostdin", ...args], { maxBuffer: 64 * 1048576 }); return r.stderr + r.stdout; }
  catch (e) { return (e.stderr || "") + (e.stdout || ""); }
}

/** Mono 16-bit PCM decoded in memory. */
export function pcm(video, hz = 11025) {
  return new Promise((ok, fail) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-nostdin", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", String(hz), "-f", "s16le", "-"]);
    const bufs = []; p.stdout.on("data", (b) => bufs.push(b)); p.on("error", fail);
    p.on("close", () => { const b = Buffer.concat(bufs); ok(new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2))); });
  });
}
