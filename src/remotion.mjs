// Turns the measured rhythm into a Remotion project skeleton: same durations and cuts, placeholder shots.
// Nothing from the analysed video is copied (no frames, audio, text or brand).
import fs from "node:fs";
import path from "node:path";

/** @param {object} m result of measure()  @param {string} dir folder to create (must be empty or missing) */
export function exportRemotion(m, dir) {
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error(`folder is not empty: ${dir}`);
  const fps = Math.round(m.fps) || 30;
  // round the cut positions (not each length) so rounding errors do not pile up
  const shots = m.shots.map((s) => ({ n: s.n, from: Math.round(s.start * fps), durationInFrames: Math.max(1, Math.round(s.end * fps) - Math.round(s.start * fps)) }));
  const last = shots[shots.length - 1];
  const recipe = {
    fps, width: m.width, height: m.height, durationInFrames: last.from + last.durationInFrames,
    bpm: m.audio?.bpm ?? null, beatFrames: (m.audio?.beats || []).map((t) => Math.round(t * fps)), shots,
  };
  const files = {
    "package.json": JSON.stringify({
      name: "recipe-video", private: true,
      scripts: { dev: "remotion studio", render: "remotion render Recipe out/recipe.mp4" },
      dependencies: { "@remotion/cli": "^4.0.0", react: "^19.0.0", "react-dom": "^19.0.0", remotion: "^4.0.0" },
    }, null, 2) + "\n",
    "src/recipe.json": JSON.stringify(recipe, null, 1) + "\n",
    "src/index.js": `import { registerRoot } from "remotion";\nimport { Root } from "./Root.jsx";\n\nregisterRoot(Root);\n`,
    "src/Root.jsx": `import { Composition } from "remotion";
import { Video } from "./Video.jsx";
import recipe from "./recipe.json";

export const Root = () => (
  <Composition id="Recipe" component={Video} fps={recipe.fps} width={recipe.width} height={recipe.height} durationInFrames={recipe.durationInFrames} />
);
`,
    "src/Video.jsx": `import { AbsoluteFill, Sequence, useVideoConfig } from "remotion";
import recipe from "./recipe.json";

const COLORS = ["#1d3557", "#e63946", "#2a9d8f", "#f4a261", "#6d597a", "#386641"];

// Replace this placeholder with your own footage, text and graphics for each shot.
const Shot = ({ shot }) => {
  const { width, fps } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: COLORS[(shot.n - 1) % COLORS.length], justifyContent: "center", alignItems: "center", color: "white", fontFamily: "sans-serif" }}>
      <div style={{ fontSize: width / 8, fontWeight: 800 }}>Shot {shot.n}</div>
      <div style={{ fontSize: width / 18 }}>{(shot.durationInFrames / fps).toFixed(2)} s</div>
    </AbsoluteFill>
  );
};

export const Video = () => (
  <AbsoluteFill>
    {recipe.shots.map((shot) => (
      <Sequence key={shot.n} from={shot.from} durationInFrames={shot.durationInFrames}>
        <Shot shot={shot} />
      </Sequence>
    ))}
  </AbsoluteFill>
);
`,
    "README.md": `# Recipe skeleton\n\nShot durations and cuts measured by vidreceita. Placeholders only: bring your own footage and music.\n\n\`\`\`bash\nnpm install\nnpm run dev\nnpm run render\n\`\`\`\n\nRemotion has its own license (https://remotion.dev/license); check it before commercial use.\n`,
    ".gitignore": "node_modules/\nout/\n",
  };
  for (const [f, text] of Object.entries(files)) { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); }
  return { dir, shots: shots.length, ...recipe };
}
