// Keeps one complete version of the app in the browser: it opens offline, and an update
// replaces every file at once, when the user agrees (or once every Rubato window is closed).
// The list is written by tools/release.py. Run it before publishing, or nobody gets the update.
/* files:start */
const FILES = {
  "index.html": "27615c020528051a",
  "style.css": "f77fa95a243cd629",
  "app.js": "c30289422dc05a35",
  "pwa.js": "b3d416d1b4394bf0",
  "i18n.js": "4262c0bc2a79bf37",
  "backup.js": "6b68e7d30b3b50f5",
  "audio-edit.js": "d43d973b6066c679",
  "manifest.webmanifest": "7a735b53155517d1",
  "vendor/worker-shim.js": "6a57d09e18a65c1d",
  "vendor/ace.worker.js": "a5997a26fdfd2acc",
  "examples/examples.json": "f0c3bf23d635b895",
  "icons/icon-192.png": "f7c314d7fcdd2e55",
  "icons/icon-512.png": "8324ff3863bebcc0",
  "icons/maskable-512.png": "07733f153395114f",
  "icons/apple-touch-icon.png": "532ec6394b4ca29f",
  "icons/favicon-48.png": "e34a66114587206f"
};
/* files:end */
const VERSION = Object.values(FILES).join("").replace(/[^a-z0-9]/gi, "");
const APP = "rubato-app-", EXT = "rubato-ext-v1";

const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const digest = async (buf) => hex(await crypto.subtle.digest("SHA-256", buf));
const cacheName = async () => APP + (await digest(new TextEncoder().encode(VERSION))).slice(0, 12);
const urlOf = (file) => new URL(file, self.registration.scope).href;
// Not the file's own address: Chromium precompiles scripts stored under it during install,
// and that fails on the 430 KB engine.
const keyOf = (file) => urlOf(file) + "?kept";

self.addEventListener("install", (e) => e.waitUntil((async () => {
  // GitHub Pages can serve the previous files for ten minutes after a release. Each file must
  // match its fingerprint; otherwise the install fails, nothing changes, and it is tried again later.
  const name = await cacheName(), known = await caches.has(name), cache = await caches.open(name);
  try {
    // One at a time, and checked once stored: browsers short of storage can fail on parallel or copied responses.
    for (const [file, want] of Object.entries(FILES)) {
      const res = await fetch(urlOf(file), { cache: "reload" });
      if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
      await cache.put(keyOf(file), res);
      const stored = await (await cache.match(keyOf(file))).arrayBuffer();
      if (!(await digest(stored)).startsWith(want)) throw new Error(`${file} is not the released version yet`);
    }
  } catch (err) {
    if (!known) await caches.delete(name); // a cache that was already there may be in use
    throw err;
  }
})()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const keep = await cacheName(); // only our own caches: the model lives in others
  for (const k of await caches.keys()) if (k.startsWith(APP) && k !== keep) await caches.delete(k);
})()));

self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });

// Fonts and the MP3 encoder: their addresses never change content, so keep what was used.
const external = (u) => u.origin === "https://fonts.googleapis.com" || u.origin === "https://fonts.gstatic.com" || u.href.startsWith("https://cdn.jsdelivr.net/npm/@breezystack/lamejs@");

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET") return;
  if (external(url)) return e.respondWith(keepUsed(request));
  const scope = self.registration.scope;
  if (!url.href.startsWith(scope)) return; // the model's files are not ours to handle
  let file = decodeURIComponent((url.origin + url.pathname).slice(scope.length));
  if (request.mode === "navigate" && file === "") file = "index.html";
  if (!Object.hasOwn(FILES, file)) return; // the example MP3s, for one
  e.respondWith((async () => (await (await caches.open(await cacheName())).match(keyOf(file))) ?? fetch(request))());
});

async function keepUsed(request) {
  const cache = await caches.open(EXT), hit = await cache.match(request.url);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request.url, res.clone()).catch(() => {}); // storage full: just don't keep it
  return res;
}
