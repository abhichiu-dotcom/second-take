/** Turns a recording into loudness, pitch, pauses and syllables. Everything runs on 16 kHz mono audio. */
export const RATE = 16000;
/** Seconds between measurements. */
export const HOP = 0.01;
const H = RATE * HOP;

export type Pause = { start: number; end: number };
export type Take = { seconds: number; loud: Float32Array; pitch: Float32Array; speaking: Uint8Array; start: number; end: number; pauses: Pause[]; syllables: number[]; mfcc: Float32Array[] };

/** A gap shorter than this is just part of a word. */
export const SHORTEST_PAUSE = 0.25;

export function analyze(x: Float32Array): Take {
  const n = Math.max(1, Math.floor(x.length / H)), loud = loudness(x, n), speaking = speech(loud);
  const first = speaking.indexOf(1), last = speaking.lastIndexOf(1);
  if (first < 0) throw new Error("There's no speech in that recording. Check that the right microphone is on, then try again.");
  const pauses: Pause[] = [];
  for (let i = first; i <= last; i++) { if (speaking[i]) continue; let j = i; while (!speaking[j]) j++; if ((j - i) * HOP >= SHORTEST_PAUSE - 1e-9) pauses.push({ start: i * HOP, end: j * HOP }); i = j; }
  const pitch = pitchTrack(x, n, speaking);
  return { seconds: x.length / RATE, loud, pitch, speaking, start: first * HOP, end: (last + 1) * HOP, pauses, syllables: syllables(loudness(vowelBand(x), n, WIN), pitch, speaking), mfcc: mfcc(x, n) };
}

/** Loudness in decibels, over 30 ms. */
function loudness(x: Float32Array, n: number, half = 240) {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0, c = 0; const m = i * H + H / 2; for (let k = Math.max(0, m - half); k < Math.min(x.length, m + half); k++) { s += x[k]! * x[k]!; c++; } out[i] = 10 * Math.log10(s / Math.max(1, c) + 1e-10); }
  return out;
}

/** Speech is whatever stands clearly above this recording's own background noise. */
function speech(loud: Float32Array) {
  const sorted = Float32Array.from(loud).sort(), at = (p: number) => sorted[Math.floor(p * (sorted.length - 1))]!;
  const top = at(0.95), floor = Math.max(at(0.05), top - 60), cut = top - floor < 12 ? (top > -45 ? -Infinity : Infinity) : floor + 0.35 * (top - floor);
  const on = Uint8Array.from(loud, (d) => (d > cut ? 1 : 0));
  // Close tiny gaps inside words, then drop clicks too short to be speech.
  const flip = (value: number, shortest: number) => { for (let i = 0; i < on.length; i++) { if (on[i] !== value) continue; let j = i; while (j < on.length && on[j] === value) j++; if (j - i < shortest && (value === 1 || (i > 0 && j < on.length))) on.fill(1 - value, i, j); i = j; } };
  flip(0, 12); flip(1, 6);
  return on;
}

/** Pitch by the YIN method (de Cheveigné and Kawahara, 2002), on audio thinned to 8 kHz. Zero means no clear pitch. */
function pitchTrack(x: Float32Array, n: number, speaking: Uint8Array) {
  const y = new Float32Array(x.length >> 1); for (let i = 0; i < y.length; i++) y[i] = (x[2 * i]! + x[2 * i + 1]!) / 2;
  const rate = RATE / 2, W = 240, lo = Math.floor(rate / 450), hi = Math.ceil(rate / 65), d = new Float32Array(hi + 2), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (!speaking[i]) continue;
    const s = i * (H / 2) - W / 2; if (s < 0 || s + W + hi + 1 >= y.length) continue;
    let sum = 0; d[0] = 1; let found = 0;
    for (let t = 1; t <= hi + 1; t++) { let e = 0; for (let k = 0; k < W; k++) { const z = y[s + k]! - y[s + k + t]!; e += z * z; } sum += e; d[t] = sum > 0 ? (e * t) / sum : 1; }
    for (let t = lo; t <= hi; t++) if (d[t]! < 0.15) { while (t < hi && d[t + 1]! < d[t]!) t++; found = t; break; }
    // Fast speech is less regular. Accept the best match if it's still fairly good.
    if (!found) { let best = lo; for (let t = lo; t <= hi; t++) if (d[t]! < d[best]!) best = t; if (d[best]! < 0.35) found = best; }
    if (!found) continue;
    const a = d[found - 1]!, b = d[found]!, c = d[found + 1]!, bend = a - 2 * b + c;
    out[i] = rate / (found + (bend > 0 ? (a - c) / (2 * bend) : 0));
  }
  // A median over 50 ms removes single-frame jumps of an octave.
  return Float32Array.from(out, (v, i) => { if (!v) return 0; const w: number[] = []; for (let k = i - 2; k <= i + 2; k++) if (out[k]) w.push(out[k]!); return w.length < 3 ? 0 : w.sort((p, q) => p - q)[w.length >> 1]!; });
}

/** Keep roughly 300 to 2500 Hz, where vowels are strong and hiss and hum aren't. */
function vowelBand(x: Float32Array) {
  const out = new Float32Array(x.length), up = Math.exp((-2 * Math.PI * 300) / RATE), dn = 1 - Math.exp((-2 * Math.PI * 1800) / RATE); let h = 0, l1 = 0, l2 = 0, last = 0;
  for (let i = 0; i < x.length; i++) { h = up * (h + x[i]! - last); last = x[i]!; l1 += dn * (h - l1); l2 += dn * (l1 - l2); out[i] = l2; }
  return out;
}

/** Each syllable has a loud, voiced center with a dip on each side (after de Jong and Wempe, 2009). */
const DIP = 1.5, SMOOTH = 1, WIN = 160;
function syllables(loud: Float32Array, pitch: Float32Array, speaking: Uint8Array) {
  const s = Float32Array.from(loud, (_, i) => { let t = 0, c = 0; for (let k = Math.max(0, i - SMOOTH); k <= Math.min(loud.length - 1, i + SMOOTH); k++) { t += loud[k]!; c++; } return t / c; });
  const out: number[] = []; let peak = -1, low = Infinity;
  for (let i = 1; i < s.length - 1; i++) {
    low = Math.min(low, s[i]!);
    if (!(s[i]! >= s[i - 1]! && s[i]! > s[i + 1]! && speaking[i] && (pitch[i] || pitch[i - 2] || pitch[i + 2]))) continue;
    if (peak < 0 || s[i]! - low >= DIP && s[peak]! - low >= DIP) { out.push(i * HOP); peak = i; low = s[i]!; }
    else if (s[i]! > s[peak]!) { out[out.length - 1] = i * HOP; peak = i; low = s[i]!; }
  }
  return out;
}

const FFT = 512, BANDS = 24, COEFS = 12;
/** The shape of the sound every 20 ms, which is what lets two takes of the same words be matched. */
function mfcc(x: Float32Array, n: number) {
  const mel = (f: number) => 1127 * Math.log(1 + f / 700), top = mel(7000), edges = Array.from({ length: BANDS + 2 }, (_, i) => ((700 * (Math.exp((mel(80) + ((top - mel(80)) * i) / (BANDS + 1)) / 1127) - 1)) * FFT) / RATE);
  const out: Float32Array[] = [], re = new Float32Array(FFT), im = new Float32Array(FFT);
  for (let f = 0; f < n; f += 2) {
    const s = f * H - FFT / 2 + H / 2;
    for (let k = 0; k < FFT; k++) { const v = (x[s + k] ?? 0) - 0.97 * (x[s + k - 1] ?? 0); re[k] = v * (0.54 - 0.46 * Math.cos((2 * Math.PI * k) / (FFT - 1))); im[k] = 0; }
    fft(re, im);
    const bands = Array.from({ length: BANDS }, (_, b) => { const [l, c, r] = [edges[b]!, edges[b + 1]!, edges[b + 2]!]; let e = 1e-8; for (let k = Math.ceil(l); k < r; k++) e += (k < c ? (k - l) / (c - l) : (r - k) / (r - c)) * (re[k]! ** 2 + im[k]! ** 2); return Math.log(e); });
    out.push(Float32Array.from({ length: COEFS + 1 }, (_, c) => bands.reduce((a, e, b) => a + e * Math.cos((Math.PI * c * (b + 0.5)) / BANDS), 0) * (c === 0 ? 0.35 : 1)));
  }
  // Put every coefficient on the same scale, so a different microphone or distance matters less.
  for (let c = 0; c <= COEFS; c++) { const m = out.reduce((a, v) => a + v[c]!, 0) / out.length, sd = Math.sqrt(out.reduce((a, v) => a + (v[c]! - m) ** 2, 0) / out.length) || 1; for (const v of out) v[c] = (v[c]! - m) / sd; }
  return out;
}

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, r = re[q]! * c - im[q]! * s, m = re[q]! * s + im[q]! * c; re[q] = re[p]! - r; im[q] = im[p]! - m; re[p]! += r; im[p]! += m; } }
}
