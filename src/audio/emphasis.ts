import { HOP, type Take } from "./analyze.ts";
import { vowels, type Part } from "./compare.ts";

/** One syllable: when it happens and how far it stands out from its phrase, from 0 to 1. */
export type Beat = { t: number; weight: number };
export type Stress = { beats: Beat[]; near: string };

/** Which syllables stand out: louder, higher or longer than the ones around them. */
export function emphasis(t: Take, p: Part, text = ""): Stress {
  const hits = t.syllables.filter((s) => s >= p.start - 0.02 && s <= p.end + 0.02);
  if (hits.length < 3) return { beats: hits.map((s) => ({ t: s, weight: 0 })), near: "" };
  const loud: number[] = [], high: number[] = [], long: number[] = [];
  hits.forEach((s, i) => {
    const a = Math.round((i ? (hits[i - 1]! + s) / 2 : p.start) / HOP), b = Math.round((i < hits.length - 1 ? (s + hits[i + 1]!) / 2 : p.end) / HOP), notes: number[] = []; let top = -99;
    for (let k = a; k < b; k++) { top = Math.max(top, t.loud[k] ?? -99); if (t.pitch[k]) notes.push(12 * Math.log2(t.pitch[k]! / 100)); }
    // Last syllables stretch before a pause whether or not they matter, so length is capped.
    loud.push(top); high.push(notes.length ? mid(notes) : NaN); long.push(Math.min(b, Math.round((s + 0.3) / HOP)) - Math.max(a, Math.round((s - 0.3) / HOP)));
  });
  const parts = [level(loud).map((v) => v / 4), level(high).map((v) => v / 2), level(long).map((v) => v / (0.7 * mid(long)))];
  const raw = hits.map((_, i) => parts.reduce((s, v) => s + Math.max(-1.5, Math.min(3, v[i]!)), 0)), lo = mid(raw), hi = Math.max(...raw), span = Math.max(1.6, hi - lo);
  const beats = hits.map((s, i) => ({ t: s, weight: Math.max(0, Math.min(1, (raw[i]! - lo) / span)) }));
  return { beats, near: hi - lo < 1 ? "" : around(text, (raw.indexOf(hi) + 0.5) / hits.length) };
}
/** The word about this far through the line, with its neighbors, because there's no speech recognition to say exactly. */
function around(text: string, share: number): string {
  const words = text.split(/\s+/).filter(Boolean); if (words.length < 2) return "";
  const size = words.map(vowels), all = size.reduce((a, b) => a + b, 0); let at = 0, i = 0; for (; i < words.length - 1; i++) { at += size[i]!; if (at / all > share) break; }
  return words.slice(Math.max(0, i - 1), i + 2).join(" ").replace(/[,.;:!?]+$/, "");
}
const mid = (v: number[]) => { const s = v.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
/** Distance above a straight line through the values, because lines drift down as breath runs out. */
function level(v: number[]): number[] {
  const pts = v.map((y, x) => [x, y] as const).filter(([, y]) => !Number.isNaN(y)), n = pts.length; if (n < 2) return v.map(() => 0);
  const mx = pts.reduce((s, [x]) => s + x, 0) / n, my = pts.reduce((s, [, y]) => s + y, 0) / n, k = n < 4 ? 0 : pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / Math.max(1e-6, pts.reduce((s, [x]) => s + (x - mx) ** 2, 0));
  return v.map((y, x) => (Number.isNaN(y) ? 0 : y - (my + k * (x - mx))));
}
