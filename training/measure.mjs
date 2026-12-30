// node training/measure.mjs <folder of CREMA-D .wav files> <out.csv> [mic]
// Measures every clip with the app's own code. "mic" also changes the sound, as a different microphone and room would.
import fs from "node:fs";
import { analyze } from "../src/audio/analyze.ts";
import { describe } from "../src/audio/features.ts";

const [dir, out, mic] = process.argv.slice(2), rows = []; let seed = 1007;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function change(x) {
  const g = (rnd() - 0.5) * 1.2, h = rnd() - 0.5, c = 0.05 + 0.35 * rnd(), c2 = 0.3 + 0.5 * rnd(), noise = 10 ** (-(34 + rnd() * 26) / 20), y = new Float32Array(x.length); let l = 0, m = 0, w = 0, peak = 1e-6;
  x.forEach((v, k) => { l += c * (v - l); m += c2 * (v - m); y[k] = v + g * l + h * (v - m); peak = Math.max(peak, Math.abs(y[k])); });
  const level = (0.15 + 0.7 * rnd()) / peak; return y.map((v) => { w = 0.7 * w + (rnd() - 0.5) * noise; return v * level + w * level * peak * 0.6; });
}
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".wav")).sort()) {
  const b = fs.readFileSync(`${dir}/${f}`), at = b.indexOf("data") + 8; if (b.length < 4000) continue;
  let x = Float32Array.from({ length: (b.length - at) >> 1 }, (_, k) => b.readInt16LE(at + 2 * k) / 32768); if (mic) x = change(x);
  try { const t = analyze(x); rows.push([f, ...describe(x, t.start, t.end).map((v) => v.toFixed(4))].join(",")); } catch (e) { console.warn(f, e.message); }
}
fs.writeFileSync(out, rows.join("\n") + "\n");
