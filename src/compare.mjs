// Compare YOUR video against a REFERENCE using the same measurements, and say in plain words what to change.
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : 0);

/** @returns {{rows: object[], advice: string[], score: number}} */
export function compare(mine, ref) {
  const rows = [];
  const add = (key, label, unit, a, b, tolerance) => {
    if (a == null || b == null) return;
    const diff = pct(a, b), ok = Math.abs(diff) <= tolerance;
    rows.push({ key, label, unit, mine: a, ref: b, diffPct: diff, ok });
  };
  add("duration", "Duration", "s", mine.durationS, ref.durationS, 25);
  add("avgShot", "Average shot", "s", mine.avgShotS, ref.avgShotS, 25);
  add("cutsPer10s", "Cuts per 10 s", "", mine.cutsPer10s, ref.cutsPer10s, 25);
  add("firstCut", "First cut", "s", mine.firstCutS, ref.firstCutS, 40);
  if (mine.audio && ref.audio) {
    add("lufs", "Loudness", "LUFS", mine.audio.lufs, ref.audio.lufs, 8);
    add("bpm", "Tempo", "bpm", mine.audio.bpm, ref.audio.bpm, 15);
    add("onBeat", "Cuts on the beat", "%", mine.audio.cutsOnBeatPct, ref.audio.cutsOnBeatPct, 30);
  }
  const advice = [];
  const r = Object.fromEntries(rows.map((x) => [x.key, x]));
  if (r.cutsPer10s && !r.cutsPer10s.ok) advice.push(r.cutsPer10s.diffPct < 0
    ? `Your edit is slower: ${mine.cutsPer10s} cuts/10 s vs ${ref.cutsPer10s}. Shorten shots to about ${ref.avgShotS} s.`
    : `Your edit is busier: ${mine.cutsPer10s} cuts/10 s vs ${ref.cutsPer10s}. Let shots breathe closer to ${ref.avgShotS} s.`);
  if (r.firstCut && !r.firstCut.ok) advice.push(mine.firstCutS > ref.firstCutS
    ? `The first cut comes late (${mine.firstCutS} s vs ${ref.firstCutS} s). Move the first change of image earlier to hold attention.`
    : `The first cut comes earlier than the reference (${mine.firstCutS} s vs ${ref.firstCutS} s).`);
  if (r.duration && !r.duration.ok) advice.push(`Length differs: ${mine.durationS} s vs ${ref.durationS} s.`);
  if (r.lufs && !r.lufs.ok) advice.push(mine.audio.lufs < ref.audio.lufs
    ? `Your audio is quieter (${mine.audio.lufs} LUFS vs ${ref.audio.lufs}). Raise the mix; phones play quiet audio badly.`
    : `Your audio is louder (${mine.audio.lufs} LUFS vs ${ref.audio.lufs}). Lower it to avoid distortion/limiting.`);
  if (r.bpm && !r.bpm.ok) advice.push(`Music tempo differs (${mine.audio.bpm} bpm vs ${ref.audio.bpm}). A track near ${ref.audio.bpm} bpm gives a similar pulse.`);
  if (r.onBeat && !r.onBeat.ok && mine.audio.cutsOnBeatPct < ref.audio.cutsOnBeatPct)
    advice.push(`Only ${mine.audio.cutsOnBeatPct}% of your cuts land on a beat (reference: ${ref.audio.cutsOnBeatPct}%). Snap cuts to the beat markers.`);
  if (mine.orientation !== ref.orientation) advice.push(`Format differs: yours is ${mine.orientation}, the reference is ${ref.orientation}.`);
  if (!advice.length) advice.push("Pacing, loudness and structure are close to the reference.");
  const score = rows.length ? Math.round((rows.filter((x) => x.ok).length / rows.length) * 100) : 0;
  return { rows, advice, score };
}
