import { HOP, type Take } from "./analyze.ts";

/** Dynamic time warping: the cheapest way to walk through both takes together, staying on the same sounds. */
export function align(a: Take, b: Take): { map: (t: number) => number; cost: number } {
  const step = HOP * 2, clip = (t: Take) => ({ from: Math.floor(t.start / step), f: t.mfcc.slice(Math.floor(t.start / step), Math.ceil(t.end / step)) });
  const A = clip(a), B = clip(b), n = A.f.length, m = B.f.length;
  let prev = new Float32Array(m + 1).fill(Infinity), cur = new Float32Array(m + 1); prev[0] = 0;
  const from = new Uint8Array(n * m);
  for (let i = 1; i <= n; i++) {
    cur.fill(Infinity); const p = A.f[i - 1]!;
    for (let j = 1; j <= m; j++) {
      const q = B.f[j - 1]!; let d = 0; for (let k = 0; k < p.length; k++) d += (p[k]! - q[k]!) ** 2; d = Math.sqrt(d);
      // Moving through both at once costs a little less than waiting in one, which keeps the path from staircasing.
      const both = prev[j - 1]! + d, inA = prev[j]! + d * 1.1, inB = cur[j - 1]! + d * 1.1;
      if (both <= inA && both <= inB) cur[j] = both; else if (inA <= inB) { cur[j] = inA; from[(i - 1) * m + j - 1] = 1; } else { cur[j] = inB; from[(i - 1) * m + j - 1] = 2; }
    }
    [prev, cur] = [cur, prev];
  }
  const cost = prev[m]! / (n + m), first = new Float32Array(n).fill(-1), last = new Float32Array(n);
  for (let i = n - 1, j = m - 1; i >= 0 && j >= 0; ) { if (first[i]! < 0) last[i] = j; first[i] = j; const f = from[i * m + j]; if (f !== 2) i--; if (f !== 1) j--; }
  const map = (t: number) => { const x = Math.max(0, Math.min(n - 1, t / step - A.from)), i = Math.floor(x); const y = (first[i]! + last[i]!) / 2; return Math.max(b.start, Math.min(b.end, (B.from + y + 0.5) * step)); };
  return { map, cost };
}

export type Part = { start: number; end: number; pauseAfter: number; pace: number; pitch: number; range: number; loud: number; low: number; high: number; ending: number; swing: number };
export type Phrase = { text: string; a: Part; b: Part };

/** How far the pitch travels over the last third of a second of voice, in semitones. Above zero, the line goes up. */
function turn(v: number[]) { const w = v.slice(-34); if (w.length < 18) return NaN; const mid = (x: number[]) => [...x].sort((a, b) => a - b)[x.length >> 1]!; return mid(w.slice(-8)) - mid(w.slice(0, 8)); }

export function part(t: Take, start: number, end: number, nextStart: number | undefined): Part {
  const i = Math.round(start / HOP), j = Math.max(i + 1, Math.round(end / HOP)), voiced: number[] = [], levels: number[] = []; let loud = 0, c = 0;
  for (let k = i; k < j; k++) { if (t.pitch[k]) voiced.push(12 * Math.log2(t.pitch[k]! / 100)); if (t.speaking[k]) { loud += t.loud[k]!; c++; levels.push(t.loud[k]!); } }
  const ending = turn(voiced); levels.sort((p, q) => p - q); voiced.sort((p, q) => p - q); const q = (p: number) => voiced[Math.floor(p * (voiced.length - 1))] ?? NaN, hz = (p: number) => (voiced.length > 9 ? 100 * 2 ** (q(p) / 12) : NaN);
  return { start, end, pauseAfter: nextStart === undefined ? 0 : Math.max(0, nextStart - end), pace: t.syllables.filter((s) => s >= start && s < end).length / Math.max(0.05, c * HOP), pitch: hz(0.5), low: hz(0.05), high: hz(0.95), ending, swing: levels.length > 9 ? levels[Math.floor(0.9 * (levels.length - 1))]! - levels[Math.floor(0.1 * (levels.length - 1))]! : NaN, range: voiced.length > 9 ? q(0.9) - q(0.1) : NaN, loud: c ? loud / c : NaN };
}

/** Cut both takes wherever either of them pauses, so every phrase has a partner. */
export function phrases(a: Take, b: Take, script = ""): { phrases: Phrase[]; cost: number } {
  const { map, cost } = align(a, b), { map: back } = align(b, a);
  // A cut is a gap in each take. If only one take pauses there, the gap in the other has no length.
  type Cut = { a: [number, number]; b: [number, number] };
  const cuts: Cut[] = a.pauses.map((p) => { const m = map((p.start + p.end) / 2), q = b.pauses.find((r) => m > r.start - 0.2 && m < r.end + 0.2); const lo = map(p.start - 0.02), hi = map(p.end + 0.02); const near = q ?? b.pauses.find((r) => r.start < hi + 0.05 && r.end > lo - 0.05); return { a: [p.start, p.end], b: near ? [near.start, near.end] : [m, m] }; });
  for (const p of b.pauses) if (!cuts.some((c) => c.b[0] < p.end && c.b[1] > p.start)) { const m = back((p.start + p.end) / 2); cuts.push({ a: [m, m], b: [p.start, p.end] }); }
  cuts.sort((p, q) => p.a[0] - q.a[0] || p.b[0] - q.b[0]);
  const kept: Cut[] = []; let ea = a.start, eb = b.start;
  for (const c of cuts) if (c.a[0] - ea > 0.3 && c.b[0] - eb > 0.3 && a.end - c.a[1] > 0.3 && b.end - c.b[1] > 0.3) { kept.push(c); ea = c.a[1]; eb = c.b[1]; }
  const edge = [{ a: [0, a.start], b: [0, b.start] }, ...kept, { a: [a.end, a.end], b: [b.end, b.end] }] as Cut[];
  const out = edge.slice(0, -1).map((c, i) => { const n = edge[i + 1]!, tail = i === edge.length - 2; return { text: "", a: part(a, c.a[1], n.a[0], tail ? undefined : n.a[1]), b: part(b, c.b[1], n.b[0], tail ? undefined : n.b[1]) }; });
  const words = place(script, out.map((p) => p.a.end - p.a.start + p.b.end - p.b.start));
  out.forEach((p, i) => { p.text = words[i] ?? ""; });
  return { phrases: out, cost };
}

export const vowels = (w: string) => Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, "").replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length);
/** Guess which words belong to each phrase, from how long it lasts and where the punctuation is. */
export function place(script: string, lengths: number[]): string[] {
  const words = script.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)), P = lengths.length;
  if (!words.length || !P) return [];
  if (words.length < P) return lengths.map((_, i) => words[i] ?? "");
  const total = lengths.reduce((a, b) => a + b, 0), size = [0]; for (const w of words) size.push(size.at(-1)! + vowels(w)); const all = size.at(-1)!;
  const best = Array.from({ length: P + 1 }, () => new Float64Array(words.length + 1).fill(Infinity)), from = Array.from({ length: P + 1 }, () => new Int32Array(words.length + 1)); best[0]![0] = 0;
  for (let p = 1; p <= P; p++) for (let e = p; e <= words.length; e++) {
    const stop = e === words.length ? 0 : /[.!?;:]["'”’)]*$/.test(words[e - 1]!) ? 0 : /[,–—-]["'”’)]*$/.test(words[e - 1]!) ? 0.03 : 0.15, want = lengths[p - 1]! / total;
    for (let s = p - 1; s < e; s++) { if (best[p - 1]![s] === Infinity) continue; const c = best[p - 1]![s]! + Math.abs((size[e]! - size[s]!) / all - want) + stop; if (c < best[p]![e]!) { best[p]![e] = c; from[p]![e] = s; } }
  }
  const out: string[] = []; for (let p = P, e = words.length; p > 0; p--) { const s = from[p]![e]!; out.unshift(words.slice(s, e).join(" ")); e = s; }
  return out;
}

export type Overall = { seconds: number; pace: number; words?: number; pausing: number; longest: number; pitch: number; range: number; low: number; high: number; swing: number };
export function overall(t: Take, script = ""): Overall {
  const p = part(t, t.start, t.end, undefined), rest = t.pauses.reduce((s, x) => s + x.end - x.start, 0), count = script.trim() ? script.trim().split(/\s+/).length : 0;
  return { seconds: t.end - t.start, pace: p.pace, words: count ? (count / (t.end - t.start)) * 60 : undefined, pausing: rest, longest: Math.max(0, ...t.pauses.map((x) => x.end - x.start)), pitch: p.pitch, range: p.range, low: p.low, high: p.high, swing: p.swing };
}

/** True when a phrase is squeezed so hard that one take probably stops early or skips a line. */
export const missing = (list: Phrase[]) => list.some(({ a, b }) => { const la = a.end - a.start, lb = b.end - b.start; return Math.max(la, lb) > 1.5 && Math.max(la, lb) / Math.min(la, lb) > 2.4; });

/** The biggest differences, in words. It describes what changed and leaves which is better to the actor. */
export function notes(list: Phrase[], names: [string, string]): { phrase: number; text: string }[] {
  const out: { phrase: number; text: string; size: number }[] = [], s = (x: number) => `${x.toFixed(1)} s`;
  const typicalA = median(list.map((p) => p.a.loud)), typicalB = median(list.map((p) => p.b.loud));
  list.forEach(({ a, b }, i) => {
    const gap = b.pauseAfter - a.pauseAfter, [more, less, hi, lo] = gap > 0 ? [names[1], names[0], b.pauseAfter, a.pauseAfter] : [names[0], names[1], a.pauseAfter, b.pauseAfter];
    if (Math.abs(gap) >= 0.35) out.push({ phrase: i, size: Math.abs(gap) / 0.35, text: lo < 0.1 ? `${more} stops for ${s(hi)} after this. ${less} goes straight on.` : `${more} waits ${s(hi)} after this. ${less} waits ${s(lo)}.` });
    const la = a.end - a.start, lb = b.end - b.start, r = lb / la;
    if (la > 0.4 && (r > 1.2 || r < 1 / 1.2)) out.push({ phrase: i, size: Math.abs(Math.log(r)) / Math.log(1.2), text: `${r > 1 ? names[1] : names[0]} takes ${Math.round(((r > 1 ? r : 1 / r) - 1) * 100)}% longer to say this.` });
    const d = b.range - a.range; if (Math.abs(d) >= 3) out.push({ phrase: i, size: Math.abs(d) / 3, text: `${d > 0 ? names[1] : names[0]} moves around more in pitch here.` });
    if (a.ending * b.ending < 0 && Math.min(Math.abs(a.ending), Math.abs(b.ending)) >= 1.5) out.push({ phrase: i, size: 1.4, text: `${a.ending > 0 ? names[0] : names[1]} goes up at the end. ${a.ending > 0 ? names[1] : names[0]} comes down.` });
    // Compare each phrase with its own take, because distance from the microphone changes the raw volume.
    const l = b.loud - typicalB - (a.loud - typicalA); if (Math.abs(l) >= 4) out.push({ phrase: i, size: Math.abs(l) / 4, text: `${l > 0 ? names[1] : names[0]} leans on this line more: it's louder than the rest of that take.` });
  });
  return out.sort((p, q) => q.size - p.size).slice(0, 5).map(({ phrase, text }) => ({ phrase, text }));
}
const median = (v: number[]) => { const s = v.filter((x) => !Number.isNaN(x)).sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };
