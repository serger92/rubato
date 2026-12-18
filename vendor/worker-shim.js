// Wraps the vendored ACE-Step worker so finished audio reaches the page as a
// transferable ArrayBuffer instead of a Blob. Large Blobs can become unreadable
// (NotReadableError) when the browser's blob storage spills to a full disk/quota,
// so we keep the raw bytes the worker used to build the WAV Blob.
const NativeBlob = self.Blob;
const PARTS = Symbol("parts");
self.Blob = class extends NativeBlob {
  constructor(parts = [], opts) {
    super(parts, opts);
    if (opts?.type === "audio/wav") this[PARTS] = parts;
  }
};

function concat(parts) {
  const views = parts.map((p) => p instanceof ArrayBuffer ? new Uint8Array(p) : new Uint8Array(p.buffer, p.byteOffset, p.byteLength));
  const out = new Uint8Array(views.reduce((n, v) => n + v.byteLength, 0));
  let o = 0;
  for (const v of views) { out.set(v, o); o += v.byteLength; }
  return out.buffer;
}

const post = self.postMessage.bind(self);
self.postMessage = (msg) => {
  if (msg?.type === "complete" && msg.blob?.[PARTS]) {
    const buffer = concat(msg.blob[PARTS]);
    post({ type: "complete", buffer, mime: "audio/wav" }, [buffer]);
  } else post(msg);
};

// Queue messages that arrive while the vendored script is still loading.
const early = [];
self.onmessage = (e) => early.push(e);
await import("./ace.worker.js"); // sets its own self.onmessage
for (const e of early) self.onmessage(e);
