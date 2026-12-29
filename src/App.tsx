import { useCallback, useEffect, useRef, useState } from "react";
import { compare, open, play, silence, type Clip } from "./audio/browser.ts";
import { missing } from "./audio/compare.ts";
import type { Compared } from "./audio/worker.ts";
import { About } from "./ui/About.tsx";
import { Lanes } from "./ui/Lanes.tsx";
import { Slot } from "./ui/Slot.tsx";

const SAMPLE = "To be, or not to be, that is the question. Whether 'tis nobler in the mind to suffer the slings and arrows of outrageous fortune, or to take arms against a sea of troubles, and by opposing end them.";
/** Different sentences never scored below 2.0 in testing, and the same sentence never scored above 1.62. */
const MISMATCH = 1.85;
type Two<T> = [T, T];
const s1 = (x: number) => `${x.toFixed(1)} s`;

export function App() {
  const [script, setScript] = useState(""), [clips, setClips] = useState<Two<Clip | undefined>>([undefined, undefined]);
  const [busy, setBusy] = useState<Two<boolean>>([false, false]), [errors, setErrors] = useState<Two<string>>(["", ""]);
  const [result, setResult] = useState<Compared>(), [failed, setFailed] = useState(""), [pick, setPick] = useState(0), [head, setHead] = useState<{ take: 0 | 1; t: number }>();
  const [about, setAbout] = useState(false), turn = useRef(0);
  const [a, b] = clips;

  const load = useCallback(async (i: 0 | 1, file: Blob) => {
    silence(); setBusy((v) => (i ? [v[0], true] : [true, v[1]])); setErrors((v) => (i ? [v[0], ""] : ["", v[1]]));
    try { const c = await open(file); setClips((v) => (i ? [v[0], c] : [c, v[1]])); }
    catch (e) { setErrors((v) => { const t = e instanceof Error ? e.message : String(e); return i ? [v[0], t] : [t, v[1]]; }); }
    finally { setBusy((v) => (i ? [v[0], false] : [false, v[1]])); }
  }, []);
  useEffect(() => {
    if (!a || !b) { setResult(undefined); return; }
    let live = true; setFailed("");
    const id = setTimeout(() => compare(a.take, b.take, script).then((r) => { if (!live) return; setResult(r); setPick((p) => (p < r.phrases.length ? p : 0)); }, (e: Error) => live && setFailed(e.message)), 120);
    return () => { live = false; clearTimeout(id); };
  }, [a, b, script]);
  useEffect(() => { if (result?.notes[0]) setPick(result.notes[0].phrase); }, [a, b, !result]);

  const sample = async () => { setScript(SAMPLE); const get = (x: string) => fetch(`./sample-${x}.wav`).then((r) => r.blob()); await Promise.all([get("a").then((f) => load(0, f)), get("b").then((f) => load(1, f))]); };
  const run = async (order: (0 | 1)[], phrase?: number) => {
    const me = ++turn.current;
    for (const i of order) {
      const c = clips[i]; if (!c) return; const p = phrase === undefined ? undefined : result?.phrases[phrase]?.[i ? "b" : "a"];
      const whole = await play(c, p ? p.start - 0.06 : 0, p ? p.end + 0.08 : c.sound.duration, (t) => setHead({ take: i, t }));
      if (!whole || me !== turn.current) break;
      if (order.length > 1) await new Promise((ok) => setTimeout(ok, 350)); if (me !== turn.current) break;
    }
    if (me === turn.current) setHead(undefined);
  };
  const stop = () => { turn.current++; silence(); setHead(undefined); };
  const keep = () => { stop(); setClips([b, undefined]); };

  const chosen = result?.phrases[pick], mismatch = result && result.cost > MISMATCH, partial = result && !mismatch && missing(result.phrases);
  const label = (i: number) => result?.phrases[i]?.text ? `“${result.phrases[i]!.text}”` : `Phrase ${i + 1}`;
  return (
    <>
      <header className="top"><a className="brand" href="./"><i /><i />Second Take</a><button className="plain" onClick={() => setAbout(true)}>How it works</button></header>
      <main>
        {!result && <div className="intro"><h1>Say it twice. Hear what changed.</h1><p>Record the same lines two different ways. Second Take matches them up, so you can compare any line with itself: the pauses, the pace, the pitch. Your voice never leaves this device.</p></div>}
        <section className="set" data-done={!!result}>
          <label className="script"><span>The lines <small>(optional)</small></span><textarea value={script} onChange={(e) => setScript(e.target.value)} placeholder="Paste your monologue, your pitch or your toast here, and it'll be placed on the recordings." rows={result ? 5 : 8} spellCheck={false} /></label>
          <div className="slots">
            {([0, 1] as const).map((i) => <Slot key={i} n={i} clip={clips[i]} busy={busy[i]} error={errors[i]} playing={head?.take === i} onFile={(f) => load(i, f)} onPlay={() => run([i])} onStop={stop} />)}
            {!a && !b && !busy[0] && <button className="plain" onClick={sample}>No microphone handy? Try two sample takes</button>}
            {result && <button className="plain" onClick={keep}>Keep take 2 and record another</button>}
          </div>
        </section>
        {failed && <p className="error" role="alert">{failed}</p>}
        {mismatch && <p className="warn" role="status">These two recordings don't sound like the same words, so the comparison below may be meaningless. Record the same lines in both takes.</p>}
        {partial && <p className="warn" role="status">One take seems to be missing part of the lines. The parts they share are still worth comparing, but the totals won't be.</p>}
        {result && a && b && chosen && <>
          <Lanes a={a.take} b={b.take} phrases={result.phrases} pick={pick} onPick={(i) => { stop(); setPick(i); }} head={head} />
          <div className="detail">
            <section className="line" aria-live="polite">
              <h2 className="quote">{chosen.text || `Phrase ${pick + 1}`}</h2>
              <div className="play"><button className="one" onClick={() => run([0], pick)}>Play take 1</button><button className="two" onClick={() => run([1], pick)}>Play take 2</button><button onClick={() => run([0, 1], pick)}>Back to back</button>{head && <button onClick={stop}>Stop</button>}</div>
              <table><thead><tr><td /><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
                <Row name="Length" a={s1(chosen.a.end - chosen.a.start)} b={s1(chosen.b.end - chosen.b.start)} />
                <Row name="Pace" a={`${chosen.a.pace.toFixed(1)} syllables a second`} b={`${chosen.b.pace.toFixed(1)}`} />
                {pick < result.phrases.length - 1 && <Row name="Pause after" a={chosen.a.pauseAfter < 0.1 ? "None" : s1(chosen.a.pauseAfter)} b={chosen.b.pauseAfter < 0.1 ? "None" : s1(chosen.b.pauseAfter)} />}
                <Row name="Pitch" a={Number.isNaN(chosen.a.pitch) ? "Not clear" : `${Math.round(chosen.a.pitch)} Hz`} b={Number.isNaN(chosen.b.pitch) ? "Not clear" : `${Math.round(chosen.b.pitch)} Hz`} />
                <Row name="Pitch movement" a={semi(chosen.a.range)} b={semi(chosen.b.range, true)} />
              </tbody></table>
            </section>
            <section className="notes"><h2>What changed most</h2>
              {result.notes.length ? <ol>{result.notes.map((n, i) => <li key={i}><button data-on={n.phrase === pick} onClick={() => { stop(); setPick(n.phrase); }}><q>{short(label(n.phrase))}</q>{n.text}</button></li>)}</ol> : <p>Very little. These two takes are nearly the same.</p>}
            </section>
            <section className="whole"><h2>The whole take</h2>
              <table><thead><tr><td /><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
                <Row name="Length" a={s1(result.a.seconds)} b={s1(result.b.seconds)} />
                {result.a.words !== undefined && <Row name="Words a minute" a={`${Math.round(result.a.words)}`} b={`${Math.round(result.b.words!)}`} />}
                <Row name="Time in pauses" a={s1(result.a.pausing)} b={s1(result.b.pausing)} />
                <Row name="Longest pause" a={result.a.longest ? s1(result.a.longest) : "None"} b={result.b.longest ? s1(result.b.longest) : "None"} />
                <Row name="Pitch movement" a={semi(result.a.range)} b={semi(result.b.range, true)} />
              </tbody></table>
              <p>It shows what's different. Which one is better is up to you.</p>
            </section>
          </div>
        </>}
      </main>
      {about && <About close={() => setAbout(false)} />}
    </>
  );
}
const semi = (x: number, brief = false) => (Number.isNaN(x) ? "Not clear" : `${x.toFixed(1)}${brief ? "" : " semitones"}`);
const short = (t: string) => { const w = t.replace(/[“”]/g, "").split(" "); return w.length > 7 ? `${w.slice(0, 3).join(" ")} … ${w.slice(-3).join(" ")}` : w.join(" "); };
const Row = ({ name, a, b }: { name: string; a: string; b: string }) => <tr><th scope="row">{name}</th><td>{a}</td><td>{b}</td></tr>;
