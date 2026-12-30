import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RATE, analyze } from "../src/audio/analyze.ts";
import { emphasis } from "../src/audio/emphasis.ts";
import { EMOTIONS, lean, moods, shares } from "../src/audio/emotion.ts";
import { describe as read } from "../src/audio/features.ts";
import { align, missing, notes, overall, part, phrases, place } from "../src/audio/compare.ts";

const wav = (f: string) => { const b = readFileSync(new URL(f.startsWith("take") ? `../public/${f}` : `./audio/${f}`, import.meta.url)), at = b.indexOf("data") + 8; return Float32Array.from({ length: (b.length - at) >> 1 }, (_, i) => b.readInt16LE(at + 2 * i) / 32768); };
/** Buzzing at a known pitch with known gaps, over faint noise. */
const buzz = (list: [number, number][]) => { const out: number[] = []; let ph = 0, seed = 1; for (const [hz, s] of list) for (let i = 0; i < s * RATE; i++) { ph += hz / RATE; seed = (seed * 16807) % 2147483647; const noise = (seed / 2147483647 - 0.5) * 0.0006; out.push(noise + (hz ? 0.2 * (Math.sin(2 * Math.PI * ph) + 0.6 * Math.sin(4 * Math.PI * ph) + 0.3 * Math.sin(6 * Math.PI * ph)) : 0)); } return Float32Array.from(out); };

describe("measuring", () => {
  it.each([80, 110, 165, 220, 330, 400])("hears %i Hz within 1%", (hz) => { const v = [...analyze(buzz([[0, 0.3], [hz, 1], [0, 0.3]])).pitch].filter(Boolean); expect(v.length).toBeGreaterThan(80); for (const p of v.slice(5, -5)) expect(Math.abs(p / hz - 1)).toBeLessThan(0.01); });
  it("times pauses within 30 ms and ignores short gaps", () => { const { pauses } = analyze(buzz([[0, 0.5], [150, 0.8], [0, 0.6], [150, 0.5], [0, 0.1], [150, 0.5], [0, 1.2], [150, 0.6], [0, 0.4]])); expect(pauses).toHaveLength(2); expect(Math.abs(pauses[0]!.end - pauses[0]!.start - 0.6)).toBeLessThan(0.03); expect(Math.abs(pauses[1]!.end - pauses[1]!.start - 1.2)).toBeLessThan(0.03); });
  it("explains silence instead of measuring it", () => expect(() => analyze(buzz([[0, 2]]))).toThrow(/no speech/));
});

const script = "To be, or not to be, that is the question. Whether 'tis nobler in the mind to suffer the slings and arrows of outrageous fortune, or to take arms against a sea of troubles, and by opposing end them.";
const a = analyze(wav("sample-a.wav")), b = analyze(wav("sample-b.wav"));
describe("two takes of the same lines", () => {
  // Both samples were assembled from three pieces, so the true start of each piece is known.
  const TRUE = { a: [0.272, 3.328, 7.895], b: [0.272, 5.446, 10.082] };
  const { phrases: list, cost } = phrases(a, b, script);
  it("lines up the same words, though one take is a third longer", () => { const { map } = align(a, b); for (const i of [1, 2]) expect(Math.abs(map(TRUE.a[i]! + 0.1) - (TRUE.b[i]! + 0.1))).toBeLessThan(0.15); });
  it("cuts both takes at the same place, even where only one pauses", () => { for (const i of [1, 2]) { const p = list.reduce((x, y) => (Math.abs(y.b.start - TRUE.b[i]!) < Math.abs(x.b.start - TRUE.b[i]!) ? y : x)); expect(Math.abs(p.b.start - TRUE.b[i]!)).toBeLessThan(0.06); expect(Math.abs(p.a.start - TRUE.a[i]!)).toBeLessThan(0.15); } });
  it("puts the right words on each phrase", () => { const at = list.findIndex((p) => p.text.endsWith("question.")); expect(at).toBeGreaterThanOrEqual(0); expect(list[at]!.b.pauseAfter).toBeCloseTo(1.6, 0); expect(list.map((p) => p.text).join(" ")).toBe(script); });
  it("notices the long pause first", () => expect(notes(list, ["Take 1", "Take 2"])[0]!.text).toMatch(/Take 2 (waits|stops for) 1\.\d s after this/));
  it("counts syllables within 20%", () => { const real = 51; for (const t of [a, b]) expect(Math.abs(t.syllables.length / real - 1)).toBeLessThan(0.2); });
  it("hears that the second take moves more in pitch", () => expect(overall(b).range).toBeGreaterThan(overall(a).range + 1));
  it("notices when a take stops halfway", () => { expect(missing(list)).toBe(false); expect(missing(phrases(a, analyze(wav("sample-a.wav").slice(0, RATE * 6)), script).phrases)).toBe(true); });
  it("finds no differences between a take and itself", () => { const same = phrases(a, a, script); expect(notes(same.phrases, ["1", "2"])).toEqual([]); expect(same.cost).toBeLessThan(cost / 4); });
});
describe("placing the script", () => {
  it("keeps every word, once, in order", () => { for (const n of [1, 2, 5, 12]) expect(place(script, Array(n).fill(1)).join(" ")).toBe(script); });
  it("copes with no script and very short ones", () => { expect(place("", [1, 2])).toEqual([]); expect(place("Hi", [1, 2])).toEqual(["Hi", ""]); });
});

describe("emotion", () => {
  const x = [wav("take-1.wav"), wav("take-2.wav")] as const, t = x.map((v) => analyze(v)), { phrases: list } = phrases(t[0]!, t[1]!, "It's eleven o'clock. I'm on my way to the meeting. I think I've seen this before. That is exactly what happened.");
  it("gives the same answer in the browser's code as in training", () => { for (const q of JSON.parse(readFileSync(new URL("./emotion-python.json", import.meta.url), "utf8")) as { a: number[]; b: number[]; pa: number[]; pb: number[] }[]) { const [a, b] = shares(lean(q.a, q.b)); a.forEach((v, i) => expect(v).toBeCloseTo(q.pa[i]!, 2)); b.forEach((v, i) => expect(v).toBeCloseTo(q.pb[i]!, 2)); } });
  it("hears which take of an actor it never met is angry and which is sad", () => { const { whole } = moods(x[0], x[1], list), at = (e: string) => EMOTIONS.indexOf(e); expect(whole![0][at("Angry")]).toBeGreaterThan(whole![1][at("Angry")]! + 0.3); expect(whole![1][at("Sad")]).toBeGreaterThan(whole![0][at("Sad")]! + 0.3); });
  it("finds nothing between a take and itself", () => { const { whole } = moods(x[0], x[0], phrases(t[0]!, t[0]!).phrases); whole![0].forEach((v, i) => expect(v).toBeCloseTo(whole![1][i]!, 6)); });
  it("isn't thrown by a quieter microphone", () => { const quiet = x[0].map((v) => v * 0.2), f = shares(lean(read(x[0], t[0]!.start, t[0]!.end), read(quiet, t[0]!.start, t[0]!.end))); f[0].forEach((v, i) => expect(Math.abs(v - f[1][i]!)).toBeLessThan(0.05)); });
});
describe("emphasis and endings", () => {
  // Nine even syllables, with one of them higher and louder.
  const line = (k: number) => { const list: [number, number][] = [[0, 0.3]]; for (let i = 0; i < 9; i++) list.push([i === k ? 190 : 140, 0.16], [0, 0.05]); return analyze(buzz([...list, [0, 0.3]])); };
  it.each([2, 4, 6])("finds the syllable that stands out (%i)", (k) => { const t = line(k), { beats } = emphasis(t, part(t, t.start, t.end, undefined)); expect(beats).toHaveLength(9); expect(beats.reduce((m, b, i) => (b.weight > beats[m]!.weight ? i : m), 0)).toBe(k); });
  it("hears a line go up or down at the end", () => { const end = (hz: number[]) => { const t = analyze(buzz([[0, 0.3], [150, 0.6], ...hz.map((h) => [h, 0.05] as [number, number]), [0, 0.3]])); return part(t, t.start, t.end, undefined).ending; }; expect(end([155, 162, 170, 180, 190])).toBeGreaterThan(2); expect(end([145, 138, 130, 122, 114])).toBeLessThan(-2); });
});
