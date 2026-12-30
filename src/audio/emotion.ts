import type { Phrase } from "./compare.ts";
import { describe } from "./features.ts";
import net from "./emotion.json" with { type: "json" };

export const EMOTIONS = net.names;
/** The model learned from single sentences, so anything much shorter gives it too little to go on. */
export const SHORTEST = 0.8;

/** What separates the two takes, scored for each emotion. Only the difference counts, which cancels out the speaker and the room. */
export const lean = (a: number[], b: number[]): number[] => {
  const d = net.use.map((k, i) => Math.max(-net.limit, Math.min(net.limit, (a[k]! - b[k]!) / net.scale[i]!)));
  return net.weights.map((w) => w.reduce((s, v, i) => s + v * d[i]!, 0));
};
export type Pair = [number[], number[]];
/** Weigh all 36 combinations of two emotions, then give each take its share of every emotion. */
export function shares(z: number[]): Pair {
  const a = z.map(() => 0), b = z.map(() => 0); let all = 0;
  z.forEach((p, i) => z.forEach((q, j) => { const w = Math.exp(p - q + (i === j ? net.same : 0)); a[i]! += w; b[j]! += w; all += w; }));
  return [a.map((v) => v / all), b.map((v) => v / all)];
}

export type Mood = { phrases: (Pair | undefined)[]; whole?: Pair };
export function moods(xa: Float32Array, xb: Float32Array, list: Phrase[]): Mood {
  const long = (p: Phrase) => Math.min(p.a.end - p.a.start, p.b.end - p.b.start), scores = list.map((p) => {
    if (long(p) < SHORTEST) return undefined;
    try { return lean(describe(xa, p.a.start, p.a.end), describe(xb, p.b.start, p.b.end)); } catch { return undefined; }
  });
  const known = scores.reduce((s, m, i) => s + (m ? long(list[i]!) : 0), 0);
  return { phrases: scores.map((z) => z && shares(z)), whole: known ? shares(EMOTIONS.map((_, k) => scores.reduce((s, m, i) => s + (m ? m[k]! * long(list[i]!) : 0), 0) / known)) : undefined };
}
