import { useEffect, useMemo, useRef, useState } from "react";
import { HOP, type Take } from "../audio/analyze.ts";
import type { Phrase } from "../audio/compare.ts";

type Props = { a: Take; b: Take; phrases: Phrase[]; pick: number; onPick: (i: number) => void; head?: { take: 0 | 1; t: number } };
const TAPE = 84, GAP = 92, H = TAPE * 2 + GAP + 26;

/** Two strips of tape on one clock. Each ribbon joins a phrase to the same phrase in the other take. */
export function Lanes({ a, b, phrases, pick, onPick, head }: Props) {
  const box = useRef<HTMLDivElement>(null), [W, setW] = useState(1000);
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.max(320, e!.contentRect.width))); o.observe(box.current!); return () => o.disconnect(); }, []);
  const total = Math.max(a.end - a.start, b.end - b.start), x = (t: Take, s: number) => ((s - t.start) / total) * W;
  const A = useMemo(() => shape(a, (s) => x(a, s), 0), [a, W, total]), B = useMemo(() => shape(b, (s) => x(b, s), TAPE + GAP), [b, W, total]);
  const tick = [1, 2, 5, 10, 20, 30].find((s) => (s / total) * W > 58) ?? 30;
  return (
    <div className="lanes" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} height={H} role="group" aria-label="Both takes, matched phrase by phrase">
        <rect width={x(a, a.end)} height={TAPE} className="tape one" /><rect y={TAPE + GAP} width={x(b, b.end)} height={TAPE} className="tape two" />
        {phrases.map((p, i) => { const [p0, p1, q0, q1] = [x(a, p.a.start), x(a, p.a.end), x(b, p.b.start), x(b, p.b.end)], m = TAPE + GAP / 2, y = TAPE + GAP;
          return <g key={i} className="phrase" data-on={i === pick} tabIndex={0} role="button" aria-pressed={i === pick} aria-label={p.text || `Phrase ${i + 1}`} onClick={() => onPick(i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(i); } }}>
            <path className="ribbon" d={`M${p0} ${TAPE}C${p0} ${m} ${q0} ${m} ${q0} ${y}H${q1}C${q1} ${m} ${p1} ${m} ${p1} ${TAPE}Z`} />
            <rect className="hit" x={p0} width={p1 - p0} height={TAPE} /><rect className="hit" x={q0} y={y} width={q1 - q0} height={TAPE} />
          </g>; })}
        {/* Words go on last, so a neighboring ribbon can't cover them. */}
        <g pointerEvents="none">{phrases.map((p, i) => { const [p0, p1, q0, q1] = [x(a, p.a.start), x(a, p.a.end), x(b, p.b.start), x(b, p.b.end)]; return <g key={i} className="phrase" data-on={i === pick}><Words text={p.text || `${i + 1}`} x={(p0 + p1 + q0 + q1) / 4} width={(p1 - p0 + q1 - q0) / 2 - 14} y={TAPE + GAP / 2} /></g>; })}
          <path d={A.loud} className="wave" /><path d={B.loud} className="wave" /><path d={A.pitch} className="pitch" /><path d={B.pitch} className="pitch" />
          {head && <line x1={x(head.take ? b : a, head.t)} x2={x(head.take ? b : a, head.t)} y1={head.take ? TAPE + GAP : 0} y2={head.take ? 2 * TAPE + GAP : TAPE} className="head" />}
          {Array.from({ length: Math.floor(total / tick) + 1 }, (_, i) => <text key={i} x={(i * tick / total) * W} y={H - 4} className="tick" textAnchor={i ? "middle" : "start"}>{i * tick} s</text>)}</g>
      </svg>
      <p className="key"><span><svg width="26" height="14"><path d="M0 7Q6 0 13 7T26 7" className="pitch" /></svg> pitch</span><span><svg width="26" height="14"><path d="M0 7L6 2 13 5 20 1 26 7 20 13 13 9 6 12Z" className="wave" /></svg> loudness</span><span>Pick any phrase to compare it.</span></p>
    </div>
  );
}

function shape(t: Take, x: (s: number) => number, top: number) {
  const mid = top + TAPE / 2, i0 = Math.floor(t.start / HOP), i1 = Math.ceil(t.end / HOP), step = Math.max(1, Math.round((i1 - i0) / 700));
  let peak = -99; for (let i = i0; i < i1; i++) peak = Math.max(peak, t.loud[i] ?? -99);
  const up: string[] = [], down: string[] = [];
  for (let i = i0; i < i1; i += step) { let m = -99; for (let k = i; k < Math.min(i1, i + step); k++) m = Math.max(m, t.loud[k] ?? -99); const h = Math.max(0, 1 + (m - peak) / 38) ** 1.5 * (TAPE / 2 - 5), px = x(i * HOP).toFixed(1); up.push(`${px} ${(mid - h).toFixed(1)}`); down.unshift(`${px} ${(mid + h).toFixed(1)}`); }
  // Pitch is drawn around this speaker's own middle, one octave up or down filling the tape.
  const v = [...t.pitch].filter(Boolean).sort((p, q) => p - q), center = v[v.length >> 1] ?? 100; let d = "", last = -9;
  for (let i = i0; i < i1; i++) { const p = t.pitch[i]; if (!p) continue; const y = mid - Math.max(-1, Math.min(1, Math.log2(p / center))) * (TAPE / 2 - 6); d += `${i - last > 4 ? "M" : "L"}${x(i * HOP).toFixed(1)} ${y.toFixed(1)}`; last = i; }
  return { loud: `M${up.join("L")}L${down.join("L")}Z`, pitch: d };
}

function Words({ text, x, width, y }: { text: string; x: number; width: number; y: number }) {
  const fit = Math.floor(width / 7.9), words = text.split(" "), lines = [""];
  for (const w of words) { const l = lines.at(-1)!; if (!l || (l + " " + w).length <= fit) lines[lines.length - 1] = l ? `${l} ${w}` : w; else lines.push(w); }
  if (fit < 3) return null; const show = lines.slice(0, 4).map((l) => (l.length > fit ? `${l.slice(0, Math.max(1, fit - 1))}…` : l)); if (lines.length > 4) show[3] = `${show[3]!.slice(0, Math.max(1, fit - 1))}…`;
  return <text x={x} textAnchor="middle" className="words">{show.map((l, i) => <tspan key={i} x={x} y={y + 5 + (i - (show.length - 1) / 2) * 17}>{l}</tspan>)}</text>;
}
