import { RATE, type Take } from "./analyze.ts";
import type { Answer, Compared } from "./worker.ts";

export const LONGEST = 120;
export type Clip = { sound: AudioBuffer; take: Take; file: Blob; samples: Float32Array };

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const waiting = new Map<number, (a: Answer) => void>(); let ids = 0;
worker.onmessage = (e: MessageEvent<Answer>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); };
const ask = (body: object) => new Promise<Answer>((ok, no) => { const id = ++ids; waiting.set(id, (a) => (a.error ? no(new Error(a.error)) : ok(a))); worker.postMessage({ id, ...body }); });

let context: AudioContext | undefined;
const audio = () => (context ??= new AudioContext());

export async function open(file: Blob): Promise<Clip> {
  let sound: AudioBuffer;
  try { sound = await audio().decodeAudioData(await file.arrayBuffer()); } catch { throw new Error("That file couldn't be read as audio. Try an MP3, M4A or WAV."); }
  if (sound.duration > LONGEST + 1) throw new Error(`That recording is ${Math.round(sound.duration)} seconds long. Keep each take under ${LONGEST / 60} minutes.`);
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(sound.duration * RATE)), RATE), src = off.createBufferSource();
  src.buffer = sound; src.connect(off.destination); src.start();
  const samples = (await off.startRendering()).getChannelData(0).slice();
  return { sound, file, samples, take: (await ask({ samples })).take! };
}
export const compare = async (a: Clip, b: Clip, script: string): Promise<Compared> => (await ask({ a: a.take, b: b.take, xa: a.samples, xb: b.samples, script })).compared!;

/** Record until stop() is called. Echo and noise removal are off, because they flatten the quiet parts. */
export async function record(level: (x: number) => void): Promise<{ stop: () => Promise<Blob>; cancel: () => void }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw new Error("This browser can't record. Add an audio file instead.");
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); }
  catch (e) { throw new Error(e instanceof DOMException && e.name === "NotFoundError" ? "No microphone was found. Plug one in or add an audio file." : "The microphone is blocked. Allow it in your browser's address bar, or add an audio file."); }
  const rec = new MediaRecorder(stream), parts: Blob[] = [], node = audio().createAnalyser(), src = audio().createMediaStreamSource(stream), buf = new Float32Array(1024);
  await audio().resume(); src.connect(node); let live = true;
  const meter = () => { if (!live) return; node.getFloatTimeDomainData(buf); level(Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length)); requestAnimationFrame(meter); }; meter();
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; rec.start();
  const end = () => { live = false; src.disconnect(); for (const t of stream.getTracks()) t.stop(); };
  return { stop: () => new Promise((ok) => { rec.onstop = () => { end(); ok(new Blob(parts, { type: rec.mimeType })); }; rec.stop(); }), cancel: () => { rec.ondataavailable = null; if (rec.state !== "inactive") rec.stop(); end(); } };
}

let stopNow: (() => void) | undefined;
export const silence = () => stopNow?.();
/** Play one stretch of a take. Resolves true if it reached the end. */
export async function play(c: Clip, from: number, to: number, at: (t: number) => void): Promise<boolean> {
  silence(); const ctx = audio(); await ctx.resume();
  return new Promise((ok) => {
    const src = ctx.createBufferSource(), gain = ctx.createGain(), start = ctx.currentTime + 0.02, a = Math.max(0, from), len = Math.min(c.sound.duration, to) - a; let live = true;
    src.buffer = c.sound; src.connect(gain).connect(ctx.destination);
    // Short fades stop clicks when a phrase is cut out of the middle.
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(1, start + 0.015); gain.gain.setValueAtTime(1, start + Math.max(0.02, len - 0.03)); gain.gain.linearRampToValueAtTime(0, start + Math.max(0.03, len));
    src.start(start, a, len + 0.02);
    const done = (whole: boolean) => { if (!live) return; live = false; if (stopNow === stop) stopNow = undefined; src.onended = null; try { src.stop(); } catch { /* already over */ } ok(whole); }, stop = () => done(false); stopNow = stop;
    src.onended = () => done(true);
    const tick = () => { if (!live) return; at(a + Math.max(0, Math.min(len, ctx.currentTime - start))); requestAnimationFrame(tick); }; tick();
  });
}
