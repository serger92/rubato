// Backup file: a plain ZIP (no compression) holding rubato.json and one WAV per track,
// so it can also be opened without Rubato.

import { clean, isNoop } from "./audio-edit.js";

const enc = new TextEncoder(), dec = new TextDecoder();
const MAX_ZIP = 0xffffffff; // classic ZIP limit: 4 GB
// A backup may come from someone else: refuse sizes no real one reaches (the longest track is about 46 MB).
const MAX_JSON = 64e6, MAX_WAV = 200e6, MAX_TRACKS = 20000;

const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const pause = () => new Promise(r => setTimeout(r)); // keep the page responsive

function header(name, crc, size, offset) { // offset == null: local header, else central directory entry
  const central = offset != null, len = central ? 46 : 30;
  const u8 = new Uint8Array(len + name.length), v = new DataView(u8.buffer);
  v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
  let p = 4;
  if (central) { v.setUint16(p, 20, true); p += 2; }
  v.setUint16(p, 20, true); v.setUint16(p + 2, 0x0800, true); // version, UTF-8 names
  v.setUint16(p + 8, 0x21, true);                             // date: 1980-01-01
  v.setUint32(p + 10, crc, true); v.setUint32(p + 14, size, true); v.setUint32(p + 18, size, true);
  v.setUint16(p + 22, name.length, true);
  if (central) v.setUint32(42, offset, true);
  u8.set(name, len);
  return u8;
}

async function zip(files, onProgress) {
  const parts = [], central = [];
  let offset = 0;
  for (const [i, f] of files.entries()) {
    const name = enc.encode(f.name), crc = crc32(f.data), head = header(name, crc, f.data.length);
    central.push(header(name, crc, f.data.length, offset));
    parts.push(head, f.data);
    offset += head.length + f.data.length;
    if (offset > MAX_ZIP) throw new Error("too-big");
    onProgress?.(i + 1, files.length);
    await pause();
  }
  const dirSize = central.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22), v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true);
  v.setUint16(8, files.length, true); v.setUint16(10, files.length, true);
  v.setUint32(12, dirSize, true); v.setUint32(16, offset, true);
  return [...parts, ...central, end];
}

// Stops as soon as the output is too large, whatever size the file claims.
async function inflate(raw, max) {
  const reader = raw.stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), parts = [];
  let size = 0;
  for (let r; !(r = await reader.read()).done;) {
    size += r.value.length;
    if (size > max) { reader.cancel().catch(() => {}); throw new Error("too large"); }
    parts.push(r.value);
  }
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out.buffer;
}

// Reads the directory only; each file is read from disk when asked for.
async function unzip(file) {
  const tailAt = Math.max(0, file.size - 65557);
  const tail = new DataView(await file.slice(tailAt).arrayBuffer());
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("bad-file");
  const count = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), at = tail.getUint32(e + 16, true);
  const dir = new DataView(await file.slice(at, at + size).arrayBuffer());
  const entries = new Map();
  for (let i = 0, p = 0; i < count; i++) {
    if (dir.getUint32(p, true) !== 0x02014b50) throw new Error("bad-file");
    const method = dir.getUint16(p + 10, true), crc = dir.getUint32(p + 16, true), csize = dir.getUint32(p + 20, true);
    const n = dir.getUint16(p + 28, true), x = dir.getUint16(p + 30, true), c = dir.getUint16(p + 32, true), local = dir.getUint32(p + 42, true);
    entries.set(dec.decode(new Uint8Array(dir.buffer, p + 46, n)), { method, crc, csize, local });
    p += 46 + n + x + c;
  }
  return async (name, max) => {
    const en = entries.get(name);
    if (!en) throw new Error("missing");
    if (en.csize > max) throw new Error("too large");
    const h = new DataView(await file.slice(en.local, en.local + 30).arrayBuffer());
    const start = en.local + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const raw = file.slice(start, start + en.csize);
    // Someone may have re-zipped the folder with compression.
    const buf = en.method === 8
      ? await inflate(raw, max)
      : await raw.arrayBuffer();
    if (crc32(new Uint8Array(buf)) !== en.crc) throw new Error("damaged");
    return buf;
  };
}

// → the ZIP as a list of byte arrays (the caller decides how to hand it to the browser).
export async function makeBackup(recs, settings, onProgress) {
  const tracks = [], files = [];
  for (const [i, rec] of recs.entries()) {
    const { wav, ...meta } = rec;
    const file = `tracks/${String(i + 1).padStart(3, "0")}-${rec.title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "-").slice(0, 60)}.wav`;
    tracks.push({ ...meta, file });
    files.push({ name: file, data: new Uint8Array(wav) });
  }
  const manifest = { app: "rubato", version: 1, exportedAt: new Date().toISOString(), settings, tracks };
  files.unshift({ name: "rubato.json", data: enc.encode(JSON.stringify(manifest, null, 2)) });
  return zip(files, onProgress);
}

const str = (x, max) => typeof x === "string" ? x.slice(0, max) : undefined;
const within = (x, min, max) => typeof x === "number" && x >= min && x <= max ? x : undefined; // also refuses NaN
const whole = (x, min, max) => Number.isInteger(x) ? within(x, min, max) : undefined;
function cleanTrack(m) { // keep known fields of the right type only
  const i = m?.input;
  if (!str(m?.id, 200) || !within(m.createdAt, 0, 8.64e15) || !i || typeof i.prompt !== "string") return null;
  const input = {
    prompt: str(i.prompt, 5000), lyrics: str(i.lyrics, 20000) ?? "[Instrumental]", vocal_language: str(i.vocal_language, 10) ?? "en",
    audio_duration: within(i.audio_duration, 1, 3600) ?? 60, shift: within(i.shift, 0, 20) ?? 3, num_inference_steps: whole(i.num_inference_steps, 1, 100) ?? 8,
  };
  if (within(i.bpm, 1, 1000)) input.bpm = i.bpm;
  if (str(i.keyscale, 40)) input.keyscale = str(i.keyscale, 40);
  if (str(i.timesignature, 10)) input.timesignature = str(i.timesignature, 10);
  return {
    id: str(m.id, 200), createdAt: m.createdAt, title: str(m.title, 200) || "Rubato", input, seed: whole(m.seed, 0, 0xffffffff) ?? 0,
    secs: within(m.secs, 0, 1e6) ?? 0, batch: str(m.batch, 100) ?? null, variation: str(m.variation, 20) ?? null, fav: m.fav === true,
    edit: m.edit && typeof m.edit === "object" ? m.edit : null, // checked against the audio below
  };
}
function isPcm16Wav(buf) {
  if (buf.byteLength < 46) return false;
  const v = new DataView(buf);
  return !!(v.getUint32(0) === 0x52494646 && v.getUint32(8) === 0x57415645 && v.getUint16(20, true) === 1
    && v.getUint16(34, true) === 16 && [1, 2].includes(v.getUint16(22, true)) && within(v.getUint32(24, true), 8000, 192000)
    && buf.byteLength - 44 >= 0.1 * v.getUint32(24, true) * 2 * v.getUint16(22, true)); // at least 0.1 s
}

// → {settings, count, tracks()}; tracks() yields a record, or null for a track that can't be read.
export async function readBackup(file) {
  let read, m;
  try { read = await unzip(file); m = JSON.parse(dec.decode(await read("rubato.json", MAX_JSON))); }
  catch (e) { throw e.name === "NotReadableError" ? e : new Error("bad-file"); } // unreadable ≠ damaged
  if (m?.app !== "rubato" || !Array.isArray(m.tracks) || m.tracks.length > MAX_TRACKS) throw new Error("bad-file");
  if (m.version !== 1) throw new Error("newer");
  return {
    settings: m.settings ?? {}, count: m.tracks.length,
    async *tracks(skip) {
      for (const raw of m.tracks) {
        const rec = cleanTrack(raw);
        if (rec && skip(rec.id)) { yield { skipped: true }; continue; }
        try {
          const wav = rec && await read(raw.file, MAX_WAV);
          if (!wav || !isPcm16Wav(wav)) { yield { failed: true }; continue; }
          if (rec.edit) {
            const v = new DataView(wav), secs = (wav.byteLength - 44) / (2 * v.getUint16(22, true) * v.getUint32(24, true));
            rec.edit = clean(rec.edit, secs);
            if (isNoop(rec.edit, secs)) rec.edit = null;
          }
          yield { rec: { ...rec, wav } };
        } catch { yield { failed: true }; }
      }
    },
  };
}
