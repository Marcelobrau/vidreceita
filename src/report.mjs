// Self-contained HTML report (images embedded) — one file you can open, share or attach.
import fs from "node:fs";
import path from "node:path";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const img = (dir, rel) => { try { return "data:image/jpeg;base64," + fs.readFileSync(path.join(dir, rel)).toString("base64"); } catch { return ""; } };

const CSS = `:root{--bg:#0f1115;--card:#171a21;--ink:#e8eaf0;--mut:#8b93a7;--acc:#ffb547;--ok:#4cc38a;--bad:#ef6b6b;--line:#262b36}
@media(prefers-color-scheme:light){:root{--bg:#f5f6f8;--card:#fff;--ink:#14171f;--mut:#5d667a;--line:#e1e4ea}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:24px 16px 64px}h1{font-size:22px;margin:0 0 4px}h2{font-size:15px;text-transform:uppercase;letter-spacing:.08em;color:var(--mut);margin:28px 0 10px}
.sub{color:var(--mut);margin:0 0 18px}.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px}.stat b{display:block;font-size:24px}.stat span{color:var(--mut);font-size:12px}
.strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}.strip figure{margin:0;flex:0 0 auto;text-align:center;font-size:11px;color:var(--mut)}.strip img{height:150px;border-radius:8px;display:block;margin-bottom:4px}
svg{width:100%;height:auto;display:block}table{width:100%;border-collapse:collapse}td,th{padding:8px 6px;border-bottom:1px solid var(--line);text-align:left}th{color:var(--mut);font-weight:500;font-size:12px}
.ok{color:var(--ok)}.bad{color:var(--bad)}ul{margin:0;padding-left:20px}li{margin:4px 0}footer{margin-top:32px;color:var(--mut);font-size:12px}`;

/** Timeline: shots as bars, beats as ticks, cuts as markers. */
function timeline(m) {
  const W = 940, H = 96, x = (t) => (t / m.durationS) * W;
  const bars = m.shots.map((s, i) => `<rect x="${x(s.start) + 1}" y="36" width="${Math.max(1, x(s.end) - x(s.start) - 2)}" height="34" rx="4" fill="${i % 2 ? "#ffb547" : "#e08a1e"}" opacity=".85"><title>shot ${s.n}: ${s.start}–${s.end}s (${s.length}s)</title></rect>`).join("");
  const ticks = (m.audio?.beats || []).map((b) => `<line x1="${x(b)}" x2="${x(b)}" y1="8" y2="26" stroke="#7aa7ff" stroke-width="1" opacity=".7"/>`).join("");
  const secs = Array.from({ length: Math.floor(m.durationS / 5) + 1 }, (_, i) => i * 5).map((t) => `<text x="${x(t)}" y="90" fill="#8b93a7" font-size="10">${t}s</text>`).join("");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="timeline of shots and beats">${ticks}${bars}${secs}</svg><p class="sub" style="margin:6px 0 0">Orange = shots · blue ticks = detected beats</p>`;
}

function strip(m, dir, list, label) {
  return `<div class="strip">${list.filter((f) => f.frame).map((f) => `<figure><img src="${img(dir, f.frame)}" alt="">${label(f)}</figure>`).join("")}</div>`;
}

const list = (a) => (a && a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "<p class=sub>—</p>");

export function renderReport(m, ai = null) {
  const dir = m.framesDir, a = m.audio;
  const stat = (v, l) => (v == null ? "" : `<div class="card stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`);
  let aiHtml = "";
  if (ai) {
    aiHtml = `<h2>Recipe (AI reading)</h2><div class="card"><p>${esc(ai.summary)}</p>
      <p><b>Hook (${esc(ai.hook?.score)}/10):</b> ${esc(ai.hook?.whatHappens)} <i>${esc(ai.hook?.technique)}</i></p>
      <h2 style="margin-top:14px">Structure</h2>${list((ai.structure || []).map((s) => `${s.fromS}–${s.toS}s · ${s.role} — ${s.what}`))}
      <h2>Why it works</h2>${list(ai.whyItWorks)}<h2>Recipe</h2>${list(ai.recipe?.rules)}
      <h2>Do not copy</h2>${list(ai.doNotCopy)}<h2>Uncertainties</h2>${list(ai.uncertainties)}</div>`;
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>vidreceita — ${esc(m.file)}</title><style>${CSS}</style></head><body><main>
<h1>${esc(m.file)}</h1><p class="sub">${m.orientation} ${m.width}×${m.height} · ${m.durationS}s · ${m.fps} fps</p>
<div class="stats">${stat(m.shots.length, "shots")}${stat(m.avgShotS + " s", "average shot")}${stat(m.cutsPer10s, "cuts / 10 s")}${stat(m.firstCutS == null ? "—" : m.firstCutS + " s", "first cut")}${stat(a?.bpm ?? "—", "tempo (bpm)")}${stat(a?.lufs ?? "—", "loudness (LUFS)")}${stat(a?.cutsOnBeatPct == null ? "—" : a.cutsOnBeatPct + "%", "cuts on the beat")}</div>
<h2>Timeline</h2><div class="card">${timeline(m)}</div>
<h2>The hook (first 2.5 s)</h2><div class="card">${strip(m, dir, m.hook, (f) => `${f.t}s`)}</div>
<h2>Shot by shot</h2><div class="card">${strip(m, dir, m.shots, (s) => `#${s.n} · ${s.length}s`)}${m.noCutsDetected ? `<p class="sub">No cuts detected — a single continuous shot, or a very soft edit. Tried sensitivity down to ${m.cutThreshold}; set VIDRECEITA_CUT_THRESHOLD lower to try harder.</p>` : ""}</div>
${aiHtml}<footer>Generated by vidreceita. Measurements come from ffmpeg and are reproducible. Study technique, never copy someone else's content.</footer></main></body></html>`;
}

export function renderCompare(mine, ref, c) {
  const row = (r) => `<tr><td>${esc(r.label)}</td><td>${esc(r.mine)} ${esc(r.unit)}</td><td>${esc(r.ref)} ${esc(r.unit)}</td><td class="${r.ok ? "ok" : "bad"}">${r.diffPct > 0 ? "+" : ""}${r.diffPct}% ${r.ok ? "✓" : "✗"}</td></tr>`;
  const col = (m, t) => `<div class="card"><b>${t}</b><p class="sub">${esc(m.file)}</p>${strip(m, m.framesDir, m.hook.slice(0, 4), (f) => `${f.t}s`)}</div>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>vidreceita — compare</title><style>${CSS}.two>*{min-width:0}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:640px){.two{grid-template-columns:1fr}}</style></head><body><main>
<h1>Your video vs reference</h1><p class="sub">Similarity score: <b>${c.score}%</b> of the measurements are within tolerance.</p>
<div class="two">${col(mine, "Yours")}${col(ref, "Reference")}</div>
<h2>Numbers side by side</h2><div class="card"><table><tr><th></th><th>Yours</th><th>Reference</th><th>Difference</th></tr>${c.rows.map(row).join("")}</table></div>
<h2>What to change</h2><div class="card">${list(c.advice)}</div>
<h2>Timelines</h2><div class="card"><b>Yours</b>${timeline(mine)}<br><b>Reference</b>${timeline(ref)}</div>
<footer>Generated by vidreceita. Study technique, never copy someone else's content.</footer></main></body></html>`;
}
