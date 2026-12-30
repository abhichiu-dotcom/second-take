import { EMOTIONS, SHORTEST, type Mood, type Pair } from "../audio/emotion.ts";
import m from "../audio/emotion-metrics.json";

type Props = { mood: Mood; pick: number; onPick: (i: number) => void; names: string[]; goal: number; setGoal: (g: number) => void };
const pct = (x: number) => `${Math.round(x * 100)}%`;
const MORE = ["angrier", "more disgusted", "more fearful", "happier", "more neutral", "sadder"];
/** Under this, no single emotion stands out enough to name. An even split across six would be 17%. */
const CLEAR = 0.34;
const best = (v?: number[]) => { if (!v) return "Too short"; const t = Math.max(...v); return t < CLEAR ? "Mixed" : EMOTIONS[v.indexOf(t)]!; };
/** The emotion each take gains most over the other one. */
const gains = ([a, b]: Pair) => [a.map((x, i) => x - b[i]!), b.map((x, i) => x - a[i]!)].map((d) => ({ by: Math.max(...d), e: d.indexOf(Math.max(...d)) }));
const sum = (p: Pair) => { const g = gains(p); return Math.max(g[0]!.by, g[1]!.by) < 0.12 ? "The two takes sound much alike here." : `Take 1 sounds ${MORE[g[0]!.e]}. Take 2 sounds ${MORE[g[1]!.e]}.`; };

export function Emotion({ mood, pick, onPick, names, goal, setGoal }: Props) {
  const now = mood.phrases[pick];
  return (
    <div className="split">
      <section>
        <h3>How this phrase sounds</h3>
        {now ? <><p className="verdict" aria-live="polite">{sum(now)}</p><div className="bars" role="table" aria-label="Emotion in this phrase, by take">{EMOTIONS.map((e, k) => (
          <div role="row" key={e} data-goal={k === goal}><b role="rowheader">{e}</b>
            {now.map((v, i) => <span key={i} role="cell" className={i ? "two" : "one"} aria-label={`Take ${i + 1}: ${pct(v[k]!)}`}><i style={{ width: `${v[k]! * 100}%` }} /><em>{pct(v[k]!)}</em></span>)}
          </div>))}</div></>
          : <p>This phrase is under {SHORTEST} seconds in one of the takes, which is too short to read. Pick a longer one.</p>}
        <p className="hint">Trust the difference between the takes more than either label. On actors it had never heard, it was right {pct(m.crema.which)} of the time about which take had more of an emotion, but named the exact one only {pct(m.crema.named)} of the time. It hears tone, not words, and it can't tell what you feel.</p>
      </section>
      <section>
        <h3>Across the whole take</h3>
        <label className="goal">I'm going for <select value={goal} onChange={(e) => setGoal(+e.target.value)}><option value={-1}>nothing in particular</option>{EMOTIONS.map((e, i) => <option key={e} value={i}>{e.toLowerCase()}</option>)}</select></label>
        {mood.whole && <p className="verdict" role="status">{goal < 0 ? sum(mood.whole) : verdict(mood.whole, goal)}</p>}
        <div className="scroll"><table className="picker"><thead><tr><th>Phrase</th><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
          {names.map((n, i) => <tr key={i} data-on={i === pick} onClick={() => onPick(i)}><th scope="row"><button onClick={(e) => { e.stopPropagation(); onPick(i); }}>{n}</button></th>{[0, 1].map((j) => { const v = mood.phrases[i]?.[j]; return <td key={j}>{goal < 0 || !v ? best(v) : pct(v[goal]!)}</td>; })}</tr>)}
          <tr className="sum"><th scope="row">Whole take</th>{[0, 1].map((j) => { const v = mood.whole?.[j]; return <td key={j}>{goal < 0 || !v ? best(v) : pct(v[goal]!)}</td>; })}</tr>
        </tbody></table></div>
      </section>
    </div>
  );
}
function verdict([a, b]: Pair, g: number) {
  const x = a[g]!, y = b[g]!; if (Math.abs(x - y) < 0.06) return `Neither take is clearly ${MORE[g]} than the other.`;
  return `Take ${x > y ? 1 : 2} sounds ${MORE[g]} overall.`;
}
