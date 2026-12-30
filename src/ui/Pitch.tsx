import { useMemo, useState } from "react";
import { HOP, type Take } from "../audio/analyze.ts";
import type { Part, Phrase } from "../audio/compare.ts";
import { useWidth } from "./useWidth.ts";

const H = 260, LEFT = 52, TOP = 10, BOTTOM = 26, semi = (hz: number) => 12 * Math.log2(hz / 55);
type Point = { u: number; hz: number };
/** Every clear pitch in the phrase, with u running from 0 at its start to 1 at its end. */
const line = (t: Take, p: Part): Point[] => { const out: Point[] = []; for (let i = Math.round(p.start / HOP); i < p.end / HOP; i++) if (t.pitch[i]) out.push({ u: (i * HOP - p.start) / (p.end - p.start), hz: t.pitch[i]! }); return out; };

export function Pitch({ a, b, phrase }: { a: Take; b: Take; phrase: Phrase }) {
  const [box, W] = useWidth(), [at, setAt] = useState<number>();
  const both = useMemo(() => [line(a, phrase.a), line(b, phrase.b)] as const, [a, b, phrase]), parts = [phrase.a, phrase.b] as const;
  const s = both.flat().map((p) => semi(p.hz)).sort((x, y) => x - y), few = s.length < 10;
  const lo = Math.floor((s[Math.floor(s.length * 0.01)] ?? 10) - 1.5), hi = Math.max(lo + 12, Math.ceil((s[Math.floor(s.length * 0.99)] ?? 22) + 1.5));
  const x = (u: number) => LEFT + u * (W - LEFT - 6), y = (hz: number) => TOP + (1 - (Math.max(lo, Math.min(hi, semi(hz))) - lo) / (hi - lo)) * (H - TOP - BOTTOM);
  const draw = (v: Point[], p: Part) => { const gap = 0.05 / (p.end - p.start); return v.map((q, i) => `${i && q.u - v[i - 1]!.u < gap ? "L" : "M"}${x(q.u).toFixed(1)} ${y(q.hz).toFixed(1)}`).join(""); };
  const ticks = [60, 80, 100, 125, 150, 200, 250, 300, 400, 500].filter((h) => semi(h) >= lo && semi(h) <= hi);
  const near = (v: Point[], p: Part) => at === undefined ? undefined : v.reduce<Point | undefined>((q, r) => (Math.abs(r.u - at) < Math.min(0.06 / (p.end - p.start), q ? Math.abs(q.u - at) : 9) ? r : q), undefined);
  const hover = both.map((v, i) => near(v, parts[i]!));
  return (
    <div className="split wide">
      <section>
        <h3>Pitch through this phrase</h3>
        <div ref={box} className="plot">{few ? <p>There isn't enough clear voice in this phrase to draw its pitch.</p> : <svg viewBox={`0 0 ${W} ${H}`} height={H} role="img" aria-label="Pitch of both takes, stretched so the phrase starts and ends together" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), u = (e.clientX - r.left - LEFT) / (W - LEFT - 6); setAt(u >= 0 && u <= 1 ? u : undefined); }} onPointerLeave={() => setAt(undefined)}>
          {ticks.map((h) => <g key={h}><line x1={LEFT} x2={W} y1={y(h)} y2={y(h)} className="grid" /><text x={LEFT - 8} y={y(h) + 4} textAnchor="end" className="tick">{h} Hz</text></g>)}
          <path d={draw(both[0], phrase.a)} className="curve one" /><path d={draw(both[1], phrase.b)} className="curve two" />
          {at !== undefined && <line x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} className="cross" />}
          {hover.map((p, i) => p && <circle key={i} cx={x(p.u)} cy={y(p.hz)} r="5" className={`dot ${i ? "two" : "one"}`} />)}
          <text x={LEFT} y={H - 6} className="tick">Start of phrase</text><text x={W - 4} y={H - 6} textAnchor="end" className="tick">End</text>
        </svg>}</div>
        <p className="legend"><span className="one"><i />Take 1{hover[0] && ` ${Math.round(hover[0].hz)} Hz`}</span><span className="two"><i />Take 2{hover[1] && ` ${Math.round(hover[1].hz)} Hz`}</span></p>
      </section>
      <section>
        <h3>In numbers</h3>
        <table><thead><tr><td /><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
          {([["Typical", (p) => hz(p.pitch)], ["Lowest", (p) => hz(p.low)], ["Highest", (p) => hz(p.high)], ["Movement", (p) => (Number.isNaN(p.range) ? "Not clear" : `${p.range.toFixed(1)} semitones`)], ["End of the phrase", (p) => ending(p.ending)]] as [string, (p: Part) => string][]).map(([n, f]) => <tr key={n}><th scope="row">{n}</th><td>{f(phrase.a)}</td><td>{f(phrase.b)}</td></tr>)}
        </tbody></table>
        <p className="hint">Twelve semitones make an octave. Lines that end going up often sound like a question, or unfinished.</p>
      </section>
    </div>
  );
}
const hz = (x: number) => (Number.isNaN(x) ? "Not clear" : `${Math.round(x)} Hz`);
const ending = (x: number) => (Number.isNaN(x) ? "Not clear" : Math.abs(x) < 1 ? "Level" : `${x > 0 ? "Rises" : "Falls"} ${Math.abs(x).toFixed(1)}`);
