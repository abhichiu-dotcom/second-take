import { BANDS, FFT, HOP, RATE, analyze, bandsAt, type Take } from "./analyze.ts";

/** Make every recording equally loud and equally noisy, so the model hears the voice and not the room or the microphone. */
export function level(x: Float32Array, from: number, to: number, hiss = 24): Float32Array {
  const cut = x.slice(Math.max(0, Math.round((from - 0.05) * RATE)), Math.min(x.length, Math.round((to + 0.05) * RATE))), H = RATE * HOP, e: number[] = [];
  for (let i = 0; i + H <= cut.length; i += H) { let s = 0; for (let k = 0; k < H; k++) s += cut[i + k]! ** 2; e.push(Math.sqrt(s / H)); }
  const loud = Math.max(1e-6, e.sort((a, b) => a - b)[Math.floor(0.9 * (e.length - 1))] ?? 0), noise = 0.1 * 10 ** (-hiss / 20) * Math.sqrt(12), pad = Math.round(0.3 * RATE), out = new Float32Array(cut.length + 2 * pad); let seed = 7, soft = 0;
  for (let i = 0; i < out.length; i++) { seed = (seed * 16807) % 2147483647; soft += 0.35 * (seed / 2147483647 - 0.5 - soft); out[i] = (cut[i - pad] ?? 0) * (0.1 / loud) + soft * 2.2 * noise; }
  return out;
}
/** The full reading for one stretch of a recording. */
export function describe(x: Float32Array, from: number, to: number): number[] { const y = level(x, from, to); return features(y, analyze(y)); }

/** Numbers that describe how a stretch of speech sounds, not what it says. The emotion model reads only these. */
export function features(x: Float32Array, t: Take, from = t.start, to = t.end): number[] {
  const i0 = Math.max(0, Math.round(from / HOP)), i1 = Math.min(t.speaking.length, Math.max(i0 + 2, Math.round(to / HOP)));
  const pitch: number[] = [], jump: number[] = [], loud: number[] = [], swing: number[] = [], rough: number[] = [], runs: number[] = []; let run = 0, on = 0;
  for (let i = i0; i < i1; i++) {
    const p = t.pitch[i]!;
    if (t.speaking[i]) { on++; loud.push(t.loud[i]!); if (i > i0 && t.speaking[i - 1]) swing.push(Math.abs(t.loud[i]! - t.loud[i - 1]!)); }
    if (p) { pitch.push(12 * Math.log2(p / 55)); rough.push(t.rough[i]!); run++; if (i > i0 && t.pitch[i - 1]) jump.push(Math.abs(12 * Math.log2(p / t.pitch[i - 1]!))); }
    else if (run) { runs.push(run * HOP); run = 0; }
  }
  if (run) runs.push(run * HOP);
  const lq = quantiles(loud), pq = quantiles(pitch), rq = quantiles(rough), third = Math.floor(pitch.length / 3);
  const syllables = t.syllables.filter((s) => s >= from && s < to).length, seconds = Math.max(0.1, on * HOP);
  const out = [
    mean(pitch), sd(pitch), ...pq, pq[4]! - pq[0]!, mean(jump), sd(jump), mean(pitch.slice(-third)) - mean(pitch.slice(0, third)), slope(pitch),
    // Loudness is measured from this stretch's own loud parts, so the distance to the microphone drops out.
    sd(loud), lq[2]! - lq[4]!, lq[0]! - lq[4]!, mean(swing), sd(swing), slope(loud),
    ...rq, pitch.length / Math.max(1, on), mean(runs), sd(runs), runs.length / seconds, syllables / seconds, on / (i1 - i0),
  ];
  // The tone of the voice: 24 bands, with the overall level taken out of every frame.
  const re = new Float32Array(FFT), im = new Float32Array(FFT), H = RATE * HOP, voiced: number[][] = [], all: number[][] = [];
  for (let i = i0; i < i1; i += 2) { if (!t.speaking[i]) continue; const b = bandsAt(x, i * H - FFT / 2 + H / 2, re, im), m = mean(b), v = b.map((e) => e - m); all.push(v); if (t.pitch[i]) voiced.push(v); }
  const use = voiced.length > 5 ? voiced : all;
  const cos = (v: number[], c: number) => v.reduce((a, e, b) => a + e * Math.cos((Math.PI * c * (b + 0.5)) / BANDS), 0) / BANDS;
  for (let c = 1; c <= 13; c++) { const a = use.map((v) => cos(v, c)), d = a.slice(1).map((v, i) => Math.abs(v - a[i]!)); out.push(mean(a), sd(a), mean(d)); }
  for (let c = 1; c <= 4; c++) out.push(mean(all.map((v) => cos(v, c))), sd(all.map((v) => cos(v, c))));
  const band = (a: number, b: number) => mean(use.map((v) => mean(v.slice(a, b)))); out.push(band(0, 6) - band(12, 18), band(6, 12) - band(18, 24), band(3, 8) - band(8, 13));
  return out.map((v) => (Number.isFinite(v) ? v : 0));
}
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
const sd = (v: number[]) => { const m = mean(v); return v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) : 0; };
const quantiles = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => s[Math.floor(p * (s.length - 1))] ?? 0); };
/** Change per second of the best straight line. */
function slope(v: number[]) { const n = v.length; if (n < 5) return 0; const mx = (n - 1) / 2, my = mean(v); let a = 0, b = 0; for (let i = 0; i < n; i++) { a += (i - mx) * (v[i]! - my); b += (i - mx) ** 2; } return a / b / HOP; }
