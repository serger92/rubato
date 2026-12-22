// Keeps one complete version of the app in the browser: it opens offline, and an update
// replaces every file at once, when the user agrees (or once every Rubato window is closed).
// The list is written by tools/release.py. Run it before publishing, or nobody gets the update.
/* files:start */
const FILES = {
  "index.html": "2b776fa9a860f83b",
  "style.css": "d7165fdd6ff426a9",
  "theme.js": "420bad085afb3e36",
  "app.js": "04a9ebf6c01d75c5",
  "pwa.js": "b3d416d1b4394bf0",
  "i18n.js": "9a2dc0fe214ac24d",
  "backup.js": "c218380a98356700",
  "audio-edit.js": "d43d973b6066c679",
  "manifest.webmanifest": "7a735b53155517d1",
  "vendor/worker-shim.js": "6a57d09e18a65c1d",
  "vendor/ace.worker.js": "a5997a26fdfd2acc",
  "vendor/lamejs.js": "1c5f944911ccf2f6",
  "fonts/archivo-latin.woff2": "4c98b9d490d1698e",
  "fonts/archivo-latin-ext.woff2": "a75c792f980dc1db",
  "examples/examples.json": "f0c3bf23d635b895",
  "icons/icon-192.png": "f7c314d7fcdd2e55",
  "icons/icon-512.png": "8324ff3863bebcc0",
  "icons/maskable-512.png": "07733f153395114f",
  "icons/apple-touch-icon.png": "532ec6394b4ca29f",
  "icons/favicon-48.png": "e34a66114587206f"
};
/* files:end */
const VERSION = Object.values(FILES).join("").replace(/[^a-z0-9]/gi, "");
const APP = "rubato-app-";

const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const digest = async (buf) => hex(await crypto.subtle.digest("SHA-256", buf));
const cacheName = async () => APP + (await digest(new TextEncoder().encode(VERSION))).slice(0, 12);
const urlOf = (file) => new URL(file, self.registration.scope).href;
// Not the file's own address: Chromium precompiles scripts stored under it during install,
// and that fails on the 430 KB engine.
const keyOf = (file) => urlOf(file) + "?kept";

// GitHub Pages can serve the previous files for ten minutes after a release. Each file must
// match its fingerprint; otherwise the install fails, nothing changes, and it is tried again later.
async function fill() {
  const name = await cacheName(), known = await caches.has(name), cache = await caches.open(name);
  try {
    // One at a time, and checked once stored: browsers short of storage can fail on parallel or copied responses.
    for (const [file, want] of Object.entries(FILES)) {
      if (await isRight(cache, file, want)) continue; // already there, from an interrupted attempt
      const res = await fetch(urlOf(file), { cache: "reload" });
      if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
      await cache.put(keyOf(file), res);
      if (!(await isRight(cache, file, want))) throw new Error(`${file} is not the released version yet`);
    }
  } catch (err) {
    if (!known) await caches.delete(name); // a cache that was already there may be in use
    throw err;
  }
}
async function isRight(cache, file, want) { // removes a stored file that doesn't match
  const hit = await cache.match(keyOf(file));
  if (!hit) return false;
  if ((await digest(await hit.arrayBuffer())).startsWith(want)) return true;
  await cache.delete(keyOf(file));
  return false;
}

self.addEventListener("install", (e) => e.waitUntil(fill()));

self.addEventListener("activate", (e) => e.waitUntil((async () => {
  // Only our own caches: the model, and the other sites at this address, have theirs.
  const keep = await cacheName();
  for (const k of await caches.keys()) if (k.startsWith("rubato-") && k !== keep) await caches.delete(k);
})()));

self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== "GET") return;
  const scope = self.registration.scope;
  if (!url.href.startsWith(scope)) return; // the model's files are not ours to handle
  let file = decodeURIComponent((url.origin + url.pathname).slice(scope.length));
  if (request.mode === "navigate" && file === "") file = "index.html";
  if (!Object.hasOwn(FILES, file)) return; // the example MP3s, for one
  const hit = (async () => (await caches.open(await cacheName())).match(keyOf(file)))();
  e.respondWith(hit.then(res => res ?? fetch(request)));
  e.waitUntil(hit.then(res => res ? null : repair()));
});

// Another page at this address, or the browser, may have deleted the copy: build it again.
let repairing = null, lastTry = 0;
function repair() {
  if (!repairing && Date.now() - lastTry > 60e3) { lastTry = Date.now(); repairing = fill().catch(() => {}).finally(() => { repairing = null; }); }
  return repairing;
}
