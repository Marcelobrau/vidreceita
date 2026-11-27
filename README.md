# vidreceita

**Find out how a video was made.** Point it at any video and get the *recipe*: cuts, shot rhythm, beats, tempo, loudness and the hook — as measured numbers and a single shareable HTML report. Then compare **your** video against a **reference** and get plain-language advice on what to change.

Offline. Free. Zero runtime dependencies. Works on Reels, Shorts, TikToks, ads, trailers — anything ffmpeg can open.

![report](docs/report.png)

## Why

Editors, social media managers and creators constantly say *"make it like this one"*. Opinions about pacing are cheap; numbers are not. `vidreceita` turns a reference into facts you can match:

- How many cuts per 10 seconds? How long is the average shot?
- When does the first cut land (the hook)?
- What is the music tempo, and how many cuts land **on the beat**?
- How loud is it (LUFS) compared to yours?

Most tools either *describe* a video with an AI (and can be wrong) or give you raw ffmpeg dumps. `vidreceita` measures first, and only optionally asks a vision model to read the frames **on top of those measurements**.

## Install

Requires Node 18+ and ffmpeg (or install the optional `ffmpeg-static`, which `npm` pulls in automatically on most systems).

```bash
npx vidreceita my-video.mp4
# or
npm install -g vidreceita
```

## Use

```bash
# 1. Measure + HTML report (offline, free)
vidreceita reference.mp4 --open

# 2. Your video vs a reference — numbers side by side and what to change
vidreceita compare mine.mp4 reference.mp4 --open

# 3. Optional: also write the "recipe" (structure, why it works, what NOT to copy)
#    using a vision model through the Claude Code CLI
vidreceita reference.mp4 --ai --lang en --note "I want the same hook"

# Machine-readable output
vidreceita reference.mp4 --json
```

Output goes to `<video>.vidreceita/`: `report.html` (self-contained, images embedded), `measures.json`, and the extracted frames.

### What you get

| Measure | Meaning |
| --- | --- |
| shots, average / median / shortest / longest | edit rhythm |
| cuts per 10 s, first cut | pacing and hook speed |
| tempo (bpm), beat markers | musical pulse |
| cuts on the beat (%) | how tightly the edit follows the music |
| loudness (LUFS) | mix level; phones punish quiet audio |
| hook frames (0–2.5 s) and one frame per shot | what the viewer actually sees first |

### Compare mode

![compare](docs/compare.png)

`vidreceita compare` measures both videos with the same method and tells you, for example:

> • Your edit is slower: 1.1 cuts/10 s vs 5.6. Shorten shots to about 1.6 s.
> • The first cut comes late (6 s vs 1.6 s). Move the first change of image earlier to hold attention.
> • Music tempo differs (69 bpm vs 118). A track near 118 bpm gives a similar pulse.

Try it without any video: open [`examples/demo-compare.html`](examples/demo-compare.html) and [`examples/demo-report.html`](examples/demo-report.html) (generated from synthetic clips by `examples/make-demo.mjs`).

## Remotion skeleton

```bash
vidreceita reference.mp4 --remotion my-video
cd my-video && npm install && npm run dev
```

You get one placeholder per shot, with the measured durations and cuts. No frames, audio or text from the analysed video are copied. Remotion has [its own license](https://remotion.dev/license).

## MCP server

```bash
claude mcp add vidreceita -- npx -y vidreceita mcp
```

Tools: `measure` and `compare`, on local files.

## As a library

```js
import { measure } from "vidreceita";
import { compare } from "vidreceita/compare";

const mine = await measure("mine.mp4", "out/mine");
const ref = await measure("reference.mp4", "out/ref");
console.log(compare(mine, ref).advice);
```

## Options and environment

| | |
| --- | --- |
| `--out <dir>` | output folder |
| `--ai`, `--lang`, `--note` | optional AI reading (needs the [Claude Code](https://claude.com/claude-code) CLI on PATH) |
| `--json`, `--open` | print JSON / open the report |
| `FFMPEG` | path to ffmpeg |
| `VIDRECEITA_CUT_THRESHOLD` | fix the scene-cut sensitivity. By default it starts at 0.3 and gets more sensitive until cuts are found (re-compressed social videos often have soft cuts) |
| `VIDRECEITA_MODEL` | model used by `--ai` (default `sonnet`) |

## How it works

- **Cuts:** ffmpeg scene-change detection with adaptive sensitivity, merging cuts closer than 0.35 s.
- **Beats and tempo:** onset detection on a 20 ms energy curve, tempo by autocorrelation (60–180 bpm).
- **Loudness:** EBU R128 integrated loudness (ffmpeg `ebur128`).
- **Frames:** one per shot plus six frames across the first 2.5 s.

Honest limits: still frames cannot show animation or transitions; tempo is an estimate and is `null` for audio with too few beats; very soft dissolves can be missed (lower the threshold). Measurements are reproducible — run it twice, get the same numbers.

## Responsible use

This is a tool to **study technique** (pacing, structure, sound), not to copy other people's work. The recipe separates *what to learn* from *what not to copy* (brand, faces, on-screen text, music). Respect the rights of the videos you analyse and the terms of the platforms you download from.

## Roadmap

- [x] Export the recipe as a [Remotion](https://remotion.dev) project skeleton (same shot durations and cuts)
- [ ] On-screen text and captions with timing
- [x] MCP server so agents can call `measure` and `compare`
- [ ] More languages for the compare advice

## Development

```bash
npm test          # synthetic videos generated by ffmpeg; no fixtures needed
node examples/make-demo.mjs
```

Issues and pull requests are welcome.

## License

MIT
