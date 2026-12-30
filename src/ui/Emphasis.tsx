import type { Part, Phrase } from "../audio/compare.ts";
import type { Stress } from "../audio/emphasis.ts";
import { useWidth } from "./useWidth.ts";

const H = 84;
export function Emphasis({ stress, phrase }: { stress: [Stress, Stress]; phrase: Phrase }) {
  const [box, W] = useWidth();
  const row = (s: Stress, p: Part, n: number) => {
    const x = (t: number) => 6 + ((t - p.start) / (p.end - p.start)) * (W - 12), top = s.beats.reduce((m, b) => (b.weight > m.weight ? b : m), s.beats[0] ?? { t: 0, weight: 0 });
    return <div key={n} className={`beats ${n === 2 ? "two" : "one"}`}><h3>Take {n}</h3>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label={`Take ${n}: ${s.beats.length} syllables${s.near ? `, strongest near ${s.near}` : ""}`}><line x1="0" x2={W} y1={H - 1} y2={H - 1} className="grid" />{s.beats.map((b, i) => { const h = 8 + b.weight * (H - 14); return <rect key={i} x={x(b.t) - 5} y={H - 1 - h} width="10" height={h} rx="2" data-top={b === top && b.weight > 0} />; })}</svg>
      <p>{s.beats.length < 3 ? "Too few syllables to compare." : s.near ? <>Leans hardest around <q>{s.near}</q></> : phrase.text ? "Evenly weighted. Nothing stands out much." : "Paste your lines on the left to see which words these are."}</p></div>;
  };
  return <div ref={box}><p className="lead">Each bar is a syllable. Taller ones stand out more: they're louder, higher or longer than the ones around them.</p>{row(stress[0], phrase.a, 1)}{row(stress[1], phrase.b, 2)}
    <p className="hint">There's no speech recognition, so the words are a close guess from timing. In tests with generated speech, the stressed word was among the ones named about three times in four.</p></div>;
}
