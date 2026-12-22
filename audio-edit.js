// Non-destructive edits on 16-bit PCM WAV bytes. An edit is
// {start, end, fadeIn, fadeOut, level}: seconds, and level = even out the loudness.
// The original WAV is never modified; render() makes a new one.

export const TARGET_LUFS = -14; // the level streaming services play music at
const CEILING = 10 ** (-1 / 20); // never push peaks above -1 dBFS
const HOP = 0.1;                 // analysis step, seconds
export const MIN_LENGTH = 1;

function open(wav) {
  const v = new DataView(wav), ch = v.getUint16(22, true), sr = v.getUint32(24, true);
  const pcm = new Int16Array(wav, 44, (wav.byteLength - 44) >> 1);
  return { ch, sr, pcm, frames: Math.floor(pcm.length / ch) };
}

// Energy (K-weighted, ITU-R BS.1770) and peak of every 100 ms step. Done once per track.
export function analyse(wav) {
  const { ch, sr, pcm, frames } = open(wav);
  const hop = Math.round(sr * HOP), n = Math.ceil(frames / hop);
  const energy = new Float64Array(n), peak = new Float32Array(n);
  for (let c = 0; c < ch; c++) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0; // filter coefficients are for 48 kHz, the model's rate
    for (let f = 0; f < frames; f++) {
      const x = pcm[f * ch + c] / 32768, b = (f / hop) | 0, ax = Math.abs(x);
      if (ax > peak[b]) peak[b] = ax;
      const y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
      const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
      energy[b] += z * z;
    }
  }
  for (let b = 0; b < n; b++) energy[b] /= hop;
  return { energy, peak, seconds: frames / sr };
}

const lufs = (e) => -0.691 + 10 * Math.log10(e);
export function loudness({ energy }, start, end) {
  const a = Math.floor(start / HOP), z = Math.min(energy.length, Math.round(end / HOP));
  let blocks = []; // 400 ms windows, 75% overlap
  for (let i = a; i + 4 <= z; i++) blocks.push((energy[i] + energy[i + 1] + energy[i + 2] + energy[i + 3]) / 4);
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / xs.length;
  blocks = blocks.filter(e => e > 0 && lufs(e) > -70);
  if (!blocks.length) return null;
  const gate = lufs(mean(blocks)) - 10;
  return lufs(mean(blocks.filter(e => lufs(e) > gate)));
}

// → {gain, capped}; capped: the target can't be reached without clipping.
export function levelGain(info, edit) {
  const l = edit.level ? loudness(info, edit.start, edit.end) : null;
  if (l == null) return { gain: 1, capped: false };
  let peak = 1e-6;
  for (let i = Math.floor(edit.start / HOP), z = Math.min(info.peak.length, Math.ceil(edit.end / HOP)); i < z; i++) peak = Math.max(peak, info.peak[i]);
  const want = 10 ** ((TARGET_LUFS - l) / 20), max = CEILING / peak;
  return { gain: Math.min(want, max), capped: want > max };
}

// Where the music starts and stops, ignoring what is below about -40 dBFS.
export function findSound({ peak, seconds }) {
  const loud = (p) => p >= 0.01;
  const a = peak.findIndex(loud);
  if (a < 0) return { start: 0, end: seconds };
  let z = peak.length - 1; while (!loud(peak[z])) z--;
  const start = a ? Math.max(0, a * HOP - 0.1) : 0, end = Math.min(seconds, (z + 1) * HOP + 0.3);
  return end - start >= MIN_LENGTH ? { start, end } : { start: 0, end: seconds };
}

// Keep an edit valid for a track of this length.
export function clean(e, seconds) {
  const n = (x, d) => Number.isFinite(x) ? x : d, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const min = Math.min(MIN_LENGTH, seconds);
  const start = clamp(n(e?.start, 0), 0, seconds - min), end = clamp(n(e?.end, seconds), start + min, seconds);
  const fadeIn = clamp(n(e?.fadeIn, 0), 0, end - start);
  return { start, end, fadeIn, fadeOut: clamp(n(e?.fadeOut, 0), 0, end - start - fadeIn), level: e?.level === true };
}
export const isNoop = (e, seconds) => e.start < 0.005 && e.end > seconds - 0.005 && !e.fadeIn && !e.fadeOut && !e.level;

// Fade gain at time t (seconds from the start of the edited track).
export function fadeAt(e, t) {
  const len = e.end - e.start, curve = (x) => x >= 1 ? 1 : x <= 0 ? 0 : Math.sin(x * Math.PI / 2) ** 2;
  return (e.fadeIn ? curve(t / e.fadeIn) : 1) * (e.fadeOut ? curve((len - t) / e.fadeOut) : 1);
}

export function render(wav, edit, info = edit.level ? analyse(wav) : null) {
  const { ch, sr, pcm, frames } = open(wav);
  const e = clean(edit, frames / sr);
  const a = Math.round(e.start * sr), n = Math.min(frames, Math.round(e.end * sr)) - a;
  const out = new ArrayBuffer(44 + n * ch * 2), dst = new Int16Array(out, 44);
  new Uint8Array(out).set(new Uint8Array(wav, 0, 44));
  const v = new DataView(out);
  v.setUint32(4, 36 + dst.byteLength, true); v.setUint32(40, dst.byteLength, true);
  const gain = e.level ? levelGain(info, e).gain : 1;
  if (gain === 1) dst.set(pcm.subarray(a * ch, (a + n) * ch));
  else for (let i = 0, s = a * ch; i < dst.length; i++) dst[i] = Math.round(pcm[s + i] * gain);
  const fade = (from, to) => {
    for (let f = Math.max(0, from); f < Math.min(n, to); f++) {
      const g = fadeAt(e, f / sr);
      for (let c = 0; c < ch; c++) dst[f * ch + c] = Math.round(dst[f * ch + c] * g);
    }
  };
  const inEnd = Math.ceil(e.fadeIn * sr);
  if (e.fadeIn) fade(0, inEnd);
  if (e.fadeOut) fade(Math.max(e.fadeIn ? inEnd : 0, n - Math.ceil(e.fadeOut * sr)), n);
  return out;
}
