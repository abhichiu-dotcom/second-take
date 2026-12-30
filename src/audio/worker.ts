import { analyze, type Take } from "./analyze.ts";
import { emphasis, type Stress } from "./emphasis.ts";
import { moods, type Mood } from "./emotion.ts";
import { notes, overall, phrases, type Overall, type Phrase } from "./compare.ts";

export type Ask = { id: number; samples: Float32Array } | { id: number; a: Take; b: Take; xa: Float32Array; xb: Float32Array; script: string };
export type Compared = { phrases: Phrase[]; cost: number; notes: ReturnType<typeof notes>; a: Overall; b: Overall; mood: Mood; stress: [Stress[], Stress[]] };
export type Answer = { id: number; take?: Take; compared?: Compared; error?: string };

self.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data;
  try {
    if ("samples" in m) return self.postMessage({ id: m.id, take: analyze(m.samples) } satisfies Answer);
    const r = phrases(m.a, m.b, m.script);
    self.postMessage({ id: m.id, compared: { ...r, notes: notes(r.phrases, ["Take 1", "Take 2"]), a: overall(m.a, m.script), b: overall(m.b, m.script), mood: moods(m.xa, m.xb, r.phrases), stress: [r.phrases.map((p) => emphasis(m.a, p.a, p.text)), r.phrases.map((p) => emphasis(m.b, p.b, p.text))] } } satisfies Answer);
  } catch (x) { self.postMessage({ id: m.id, error: x instanceof Error ? x.message : String(x) } satisfies Answer); }
};
