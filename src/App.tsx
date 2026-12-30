import { useCallback, useEffect, useRef, useState } from "react";
import { compare, open, play, silence, type Clip } from "./audio/browser.ts";
import { missing } from "./audio/compare.ts";
import type { Compared } from "./audio/worker.ts";
import { About } from "./ui/About.tsx";
import { Lanes } from "./ui/Lanes.tsx";
import { Emotion } from "./ui/Emotion.tsx";
import { Emphasis } from "./ui/Emphasis.tsx";
import { Pitch } from "./ui/Pitch.tsx";
import { Slot } from "./ui/Slot.tsx";
import { Tabs } from "./ui/Tabs.tsx";

const SAMPLE = "It's eleven o'clock. I'm on my way to the meeting. I think I've seen this before. That is exactly what happened.";
/** With 900 pairs of real recordings, the same sentence scored above this 5% of the time and a different one about a third of the time. */
const MISMATCH = 3;
type Two<T> = [T, T];
const VIEWS = ["Overview", "Emotion", "Pitch", "Emphasis"] as const;
const s1 = (x: number) => `${x.toFixed(1)} s`;

export function App() {
  const [script, setScript] = useState(""), [clips, setClips] = useState<Two<Clip | undefined>>([undefined, undefined]);
  const [busy, setBusy] = useState<Two<boolean>>([false, false]), [errors, setErrors] = useState<Two<string>>(["", ""]);
  const [result, setResult] = useState<Compared>(), [failed, setFailed] = useState(""), [pick, setPick] = useState(0), [head, setHead] = useState<{ take: 0 | 1; t: number }>();
  const [about, setAbout] = useState(false), [view, setView] = useState<(typeof VIEWS)[number]>("Overview"), [goal, setGoal] = useState(-1), turn = useRef(0);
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
    const id = setTimeout(() => compare(a, b, script).then((r) => { if (!live) return; setResult(r); setPick((p) => (p < r.phrases.length ? p : 0)); }, (e: Error) => live && setFailed(e.message)), 120);
    return () => { live = false; clearTimeout(id); };
  }, [a, b, script]);
  useEffect(() => { if (result?.notes[0]) setPick(result.notes[0].phrase); }, [a, b, !result]);

  const sample = async () => { setScript(SAMPLE); const get = (x: number) => fetch(`./take-${x}.wav`).then((r) => r.blob()); await Promise.all([get(1).then((f) => load(0, f)), get(2).then((f) => load(1, f))]); };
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

  const over = () => { stop(); setClips([undefined, undefined]); setScript(""); setErrors(["", ""]); setView("Overview"); setGoal(-1); };
  const go = (i: number) => { stop(); setPick(i); };
  const chosen = result?.phrases[pick], mismatch = result && result.cost > MISMATCH, partial = result && !mismatch && missing(result.phrases);
  const label = (i: number) => result?.phrases[i]?.text ? `“${result.phrases[i]!.text}”` : `Phrase ${i + 1}`;
  const slots = <div className="slots">{([0, 1] as const).map((i) => <Slot key={i} n={i} clip={clips[i]} busy={busy[i]} error={errors[i]} playing={head?.take === i} onFile={(f) => load(i, f)} onPlay={() => run([i])} onStop={stop} />)}</div>;
  const lines = <label className="script"><span>Your lines <small>(optional)</small></span><textarea value={script} onChange={(e) => setScript(e.target.value)} placeholder="Paste a monologue, a pitch or a toast, and the words will be placed on both recordings." rows={result ? 9 : 6} spellCheck={false} /></label>;
  return (
    <>
      <header className="bar"><a className="brand" href="./"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><rect x="2" y="5" width="13" height="5" rx="1.5" className="one" /><rect x="2" y="14" width="20" height="5" rx="1.5" className="two" /></svg>Second Take</a><nav>{(a || b || script) && <button className="plain" onClick={over}>Start over</button>}<button className="plain" onClick={() => setAbout(true)}>How it works</button></nav></header>
      {!result || !a || !b || !chosen ? (
        <main className="setup">
          <div className="pitchline"><h1>Record it twice. See what changed.</h1><p>Say the same lines two different ways. Second Take matches the recordings phrase by phrase and compares the emotion, pitch, emphasis, pace and pauses.</p><p>Recordings stay on this device.</p></div>
          <div className="card">{lines}{slots}{failed && <p className="error" role="alert">{failed}</p>}
            <p className="foot">{a && !b ? "Now record the same lines again, a different way." : a && b ? "Comparing the two takes…" : <>No microphone? <button className="plain" onClick={sample} disabled={busy[0]}>Try two sample takes</button></>}</p></div>
        </main>
      ) : (
        <main className="desk">
          <aside className="rail"><h2>Takes</h2>{slots}<button className="quiet" onClick={keep}>Keep take 2, record another</button>{lines}</aside>
          <div className="stage">
            {failed && <p className="error" role="alert">{failed}</p>}
            {mismatch && <p className="warn" role="status">These two recordings may not be the same words. If they aren't, the comparison won't mean much.</p>}
            {partial && <p className="warn" role="status">One take seems to be missing part of the lines. The parts they share are still worth comparing, but the totals won't be.</p>}
            <section className="card time"><Lanes a={a.take} b={b.take} phrases={result.phrases} pick={pick} onPick={go} head={head} /></section>
            <section className="card compare">
              <div className="now"><div><p className="count">Phrase {pick + 1} of {result.phrases.length}</p><h2 aria-live="polite">{chosen.text || "Paste your lines to see the words here"}</h2></div>
                <div className="play"><button aria-label="Previous phrase" disabled={!pick} onClick={() => go(pick - 1)}>‹</button><button aria-label="Next phrase" disabled={pick === result.phrases.length - 1} onClick={() => go(pick + 1)}>›</button><button className="one" onClick={() => run([0], pick)}>Play take 1</button><button className="two" onClick={() => run([1], pick)}>Play take 2</button><button onClick={head ? stop : () => run([0, 1], pick)}>{head ? "Stop" : "Back to back"}</button></div></div>
              <Tabs all={VIEWS} on={view} pick={setView} />
              <div id="panel" role="tabpanel" aria-labelledby={`tab-${view}`}>
                {view === "Emotion" ? <Emotion mood={result.mood} pick={pick} onPick={go} names={result.phrases.map((_, i) => short(label(i)))} goal={goal} setGoal={setGoal} />
                  : view === "Pitch" ? <Pitch a={a.take} b={b.take} phrase={chosen} />
                  : view === "Emphasis" ? <Emphasis stress={[result.stress[0][pick]!, result.stress[1][pick]!]} phrase={chosen} />
                  : <div className="split">
                    <section className="notes"><h3>What changed most</h3>
                      {result.notes.length ? <ol>{result.notes.map((n, i) => <li key={i}><button data-on={n.phrase === pick} onClick={() => go(n.phrase)}>{n.text}<q>{short(label(n.phrase))}</q></button></li>)}</ol> : <p>Very little. These two takes are nearly the same.</p>}
                    </section>
                    <section className="scroll"><table><thead><tr><th>This phrase</th><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
                      <Row name="Length" a={s1(chosen.a.end - chosen.a.start)} b={s1(chosen.b.end - chosen.b.start)} />
                      <Row name="Syllables a second" a={chosen.a.pace.toFixed(1)} b={chosen.b.pace.toFixed(1)} />
                      {pick < result.phrases.length - 1 && <Row name="Pause after" a={chosen.a.pauseAfter < 0.1 ? "None" : s1(chosen.a.pauseAfter)} b={chosen.b.pauseAfter < 0.1 ? "None" : s1(chosen.b.pauseAfter)} />}
                      <Row name="Volume range" a={db(chosen.a.swing)} b={db(chosen.b.swing)} />
                    </tbody><thead><tr><th>Whole take</th><th className="one">Take 1</th><th className="two">Take 2</th></tr></thead><tbody>
                      <Row name="Length" a={s1(result.a.seconds)} b={s1(result.b.seconds)} />
                      {result.a.words !== undefined && <Row name="Words a minute" a={`${Math.round(result.a.words)}`} b={`${Math.round(result.b.words!)}`} />}
                      <Row name="Time in pauses" a={s1(result.a.pausing)} b={s1(result.b.pausing)} />
                      <Row name="Longest pause" a={result.a.longest ? s1(result.a.longest) : "None"} b={result.b.longest ? s1(result.b.longest) : "None"} />
                      <Row name="Pitch movement" a={semi(result.a.range)} b={semi(result.b.range)} />
                      <Row name="Volume range" a={db(result.a.swing)} b={db(result.b.swing)} />
                    </tbody></table></section>
                  </div>}
              </div>
            </section>
          </div>
        </main>
      )}
      {about && <About close={() => setAbout(false)} />}
    </>
  );
}
const semi = (x: number) => (Number.isNaN(x) ? "Not clear" : `${x.toFixed(1)} semitones`), db = (x: number) => (Number.isNaN(x) ? "Not clear" : `${Math.round(x)} dB`);
const short = (t: string) => { const w = t.replace(/[“”]/g, "").split(" "); return w.length > 7 ? `${w.slice(0, 3).join(" ")} … ${w.slice(-3).join(" ")}` : w.join(" "); };
const Row = ({ name, a, b }: { name: string; a: string; b: string }) => <tr><th scope="row">{name}</th><td>{a}</td><td>{b}</td></tr>;
