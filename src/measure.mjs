// Objective measurements of a video: cuts, shot lengths, beats, tempo, loudness, hook frames, key frames.
import fs from "node:fs";
import path from "node:path";
import { ffText, pcm, run, FFMPEG, round } from "./ff.mjs";

/**
 * @param {string} video  path to the video file
 * @param {string} outDir where frames are written (created if needed)
 * @param {{cutThreshold?: number, maxFrames?: number}} [opts]
 */
export async function measure(video, outDir, opts = {}) {
  const fixed = opts.cutThreshold ?? (process.env.VIDRECEITA_CUT_THRESHOLD ? Number(process.env.VIDRECEITA_CUT_THRESHOLD) : null);
  const maxFrames = opts.maxFrames ?? 16;
  video = path.resolve(video);
  fs.mkdirSync(path.join(outDir, "frames"), { recursive: true });

  // ---- metadata
  const info = await ffText(["-i", video]);
  const dm = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const duration = dm ? +dm[1] * 3600 + +dm[2] * 60 + +dm[3] : 0;
  const vs = info.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  const fps = +(info.match(/(\d+(?:\.\d+)?) fps/)?.[1] || 30);
  const width = vs ? +vs[1] : 0, height = vs ? +vs[2] : 0, hasAudio = /Audio:/.test(info);
  if (!duration || !width) throw new Error(`could not read video: ${video}`);

  // ---- cuts (scene changes). Without a fixed threshold, start at 0.3 and get more sensitive until cuts show up
  // (re-compressed social videos often have soft cuts that 0.3 misses).
  const detect = async (th) => {
    const sc = await ffText(["-i", video, "-vf", `select='gt(scene,${th})',showinfo`, "-an", "-f", "null", "-"]);
    const c = [...sc.matchAll(/pts_time:([\d.]+)/g)].map((m) => +m[1]).filter((t) => t > 0.25 && t < duration - 0.25).sort((a, b) => a - b);
    return c.filter((t, i) => i === 0 || t - c[i - 1] > 0.35); // two cuts glued together = same cut
  };
  let threshold = fixed ?? 0.3, cuts = await detect(threshold);
  if (fixed == null && duration > 6) for (const th of [0.15, 0.08]) { if (cuts.length >= 2) break; threshold = th; cuts = await detect(th); }
  const marks = [0, ...cuts, duration];
  const shots = marks.slice(0, -1).map((start, i) => ({ n: i + 1, start: round(start), end: round(marks[i + 1]), length: round(marks[i + 1] - start) }));

  // ---- audio: energy, beats, tempo, loudness
  let audio = null;
  if (hasAudio) {
    const HZ = 11025, x = await pcm(video, HZ), W = Math.round(HZ * 0.02); // 20 ms windows
    const e = []; for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let k = 0; k < W; k++) s += (x[i + k] / 32768) ** 2; e.push(Math.sqrt(s / W)); }
    const flux = e.map((v, i) => Math.max(0, Math.log(v + 1e-4) - Math.log((e[i - 1] ?? v) + 1e-4)));
    const mean = flux.reduce((a, b) => a + b, 0) / (flux.length || 1);
    const sd = Math.sqrt(flux.reduce((a, b) => a + (b - mean) ** 2, 0) / (flux.length || 1));
    const peaks = [];
    for (let i = 2; i < flux.length - 2; i++) if (flux[i] > mean + 1.5 * sd && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && (!peaks.length || (i - peaks[peaks.length - 1]) * 0.02 > 0.2)) peaks.push(i);
    const beats = peaks.map((i) => round(i * 0.02));
    let best = { bpm: 0, v: -1 }; // tempo: autocorrelation of the onset curve (60–180 bpm)
    for (let bpm = 60; bpm <= 180; bpm++) { const lag = Math.round(60 / bpm / 0.02); let s = 0; for (let i = 0; i + lag < flux.length; i++) s += flux[i] * flux[i + lag]; if (s > best.v) best = { bpm, v: s }; }
    const loud = await ffText(["-i", video, "-af", "ebur128=peak=true", "-vn", "-f", "null", "-"]);
    const lufs = +(loud.match(/I:\s+(-?[\d.]+) LUFS/g)?.pop()?.match(/-?[\d.]+/)?.[0] ?? NaN);
    const onBeat = cuts.filter((t) => beats.some((b) => Math.abs(b - t) <= 0.09)).length;
    audio = {
      lufs: Number.isFinite(lufs) ? lufs : null,
      bpm: beats.length > 6 ? best.bpm : null,
      beatCount: beats.length,
      soundPct: round((e.filter((v) => v > 0.01).length / (e.length || 1)) * 100, 0),
      cutsOnBeatPct: cuts.length ? round((onBeat / cuts.length) * 100, 0) : null,
      beats: beats.slice(0, 200),
    };
  }

  // ---- frames: one per shot (max `maxFrames`), plus the first 2.5 s (the hook)
  const picked = shots.length <= maxFrames ? shots : shots.filter((_, i) => i % Math.ceil(shots.length / maxFrames) === 0);
  const grab = (t, file, w = 360) => run(FFMPEG, ["-v", "error", "-y", "-ss", String(Math.max(0, t)), "-i", video, "-frames:v", "1", "-vf", `scale=${w}:-2`, "-q:v", "4", file]);
  for (const s of shots) s.frame = null;
  for (const s of picked) { const f = `frames/shot-${String(s.n).padStart(2, "0")}.jpg`; await grab(s.start + Math.min(s.length * 0.35, 1.2), path.join(outDir, f)); s.frame = f; }
  const hookTimes = [0.05, 0.5, 1, 1.5, 2, 2.5].filter((t) => t < duration - 0.1);
  const hook = [];
  for (const [i, t] of hookTimes.entries()) { const f = `frames/hook-${i + 1}.jpg`; await grab(t, path.join(outDir, f), 240); hook.push({ t, frame: f }); }

  const sorted = shots.map((s) => s.length).sort((a, b) => a - b);
  const result = {
    file: path.basename(video), cutThreshold: threshold, durationS: round(duration), width, height, fps, hasAudio,
    orientation: height > width ? "vertical" : width > height ? "horizontal" : "square",
    cuts: cuts.map((c) => round(c)), shots, noCutsDetected: shots.length === 1,
    avgShotS: round(duration / shots.length), medianShotS: sorted[Math.floor(sorted.length / 2)], shortestShotS: sorted[0], longestShotS: sorted[sorted.length - 1],
    cutsPer10s: round((cuts.length / duration) * 10, 1), firstCutS: cuts[0] ?? null,
    audio, hook, framesDir: outDir,
  };
  fs.writeFileSync(path.join(outDir, "measures.json"), JSON.stringify(result, null, 1));
  return result;
}
