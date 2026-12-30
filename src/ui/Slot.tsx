import { useEffect, useRef, useState } from "react";
import { LONGEST, record, type Clip } from "../audio/browser.ts";

type Props = { n: 0 | 1; clip?: Clip; busy: boolean; error: string; playing: boolean; onFile: (f: Blob) => void; onPlay: () => void; onStop: () => void };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Keep a take. Files that were opened get their own name back. */
function save(f: Blob, name: string) { const a = document.createElement("a"), kind = f.type.includes("mp4") ? "m4a" : f.type.includes("wav") ? "wav" : f.type.includes("ogg") ? "ogg" : "webm"; a.href = URL.createObjectURL(f); a.download = f instanceof File ? f.name : `${name}.${kind}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }

export function Slot({ n, clip, busy, error, playing, onFile, onPlay, onStop }: Props) {
  const rec = useRef<Awaited<ReturnType<typeof record>>>(undefined), input = useRef<HTMLInputElement>(null);
  const [on, setOn] = useState(false), [secs, setSecs] = useState(0), [level, setLevel] = useState(0), [bad, setBad] = useState("");
  const name = `Take ${n + 1}`;
  const finish = async () => { const r = rec.current; rec.current = undefined; setOn(false); if (r) onFile(await r.stop()); };
  const start = async () => { onStop(); setBad(""); try { rec.current = await record(setLevel); setSecs(0); setOn(true); } catch (e) { setBad(e instanceof Error ? e.message : String(e)); } };
  useEffect(() => { if (!on) return; const t0 = performance.now(), id = setInterval(() => { const s = (performance.now() - t0) / 1000; setSecs(s); if (s >= LONGEST) void finish(); }, 200); return () => clearInterval(id); }, [on]);
  useEffect(() => () => rec.current?.cancel(), []);
  return (
    <div className={`slot ${n ? "two" : "one"}`}>
      <b><i />{name}</b>
      {on ? <><span className="meter" aria-hidden><i style={{ width: `${Math.min(100, Math.sqrt(level) * 180)}%` }} /></span><span className="time">{clock(secs)}</span><button className="solid" onClick={finish}>Stop recording</button></>
        : busy ? <span className="state">Listening back…</span>
        : <><span className="state">{clip ? clock(clip.sound.duration) : "Nothing yet"}</span>
          {clip && <button onClick={playing ? onStop : onPlay}>{playing ? "Stop" : "Play"}</button>}
          <button className={clip ? "" : "solid"} onClick={start}>{clip ? "Record again" : "Record"}</button>
          <button onClick={() => input.current?.click()}>Use a file</button>{clip && <button onClick={() => save(clip.file, name)}>Save</button>}</>}
      <input ref={input} type="file" accept="audio/*,video/mp4,video/webm" hidden aria-label={`Audio file for ${name}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { setBad(""); onFile(f); } }} />
      {(bad || error) && <p className="error" role="alert">{bad || error}</p>}
    </div>
  );
}
