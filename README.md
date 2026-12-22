# Rubato

A small web app for text-to-music generation with
[ACE-Step v1.5 XL turbo](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers),
running 100% in the browser on WebGPU.

The model runtime (`vendor/ace.worker.js`) is the WebGPU worker from the
[Songpress Studio](https://huggingface.co/spaces/webml-community/songpress-studio) Space
(Apache-2.0; bundled third-party licenses in `vendor/LICENSE-Diffusers-js.txt`).
The UI (`index.html`, `style.css`, `app.js`) and `vendor/worker-shim.js` are new. The shim
wraps the worker so finished audio comes back as raw bytes rather than a Blob, because
large Blobs become unreadable when browser storage is full (as it can be after caching the model).
Tracks are re-encoded as 16-bit WAV.

Live version: https://serger92.github.io/rubato/ (needs a WebGPU browser; the model is about 10.7 GB, downloaded once).
Licensing of the vendored engine: see `vendor/NOTICE.md`.

## Run

Any static server works (WebGPU needs `localhost` or HTTPS):

    python3 -m http.server 8765 --bind 127.0.0.1

then open http://127.0.0.1:8765 in Chrome/Edge 113+ or Safari 26+.

First load downloads ~10.7 GB of weights from Hugging Face into the browser cache.
A GPU with plenty of memory is needed; "Low-VRAM mode" offloads weights to CPU memory.

## Features

- Tracks are saved in the browser (IndexedDB) and come back on the next visit.
- Generate 1–4 variations at once. With a fixed seed they use seed, seed+1, …
- Queue: "Generate" adds the current settings to a queue, even while another job runs.
  Waiting jobs can be removed; "Stop current" skips to the next one.
- Waveform (loudness) for each track; click or drag on it to seek.
- Download each track as WAV (16-bit) or MP3 (192 kbps, encoded in the browser with the bundled lamejs).
- Five colour themes (Nocturne, Lagoon, Neon, Glacier, Lilac) and a French / English interface,
  both remembered in the browser. Strings live in `i18n.js`.
- Tags: click genre, mood, instrument, voice and production tags to build the description (written in English for the model).
- A/B compare: variations of one batch get "Compare takes" buttons that switch to another take at the same moment.
- Deleting a track can be undone for 8 seconds (button in the message, or Ctrl/Cmd+Z).
- Progress in the tab title, "✓ ready" when tracks finish while you're elsewhere, and a system notification if you allow it.
- Time left for the current track and the whole queue, from the speeds measured on your machine (shown after the first generation).
- Favourites, search (titles, descriptions, lyrics) and renaming. A storage gauge with a button that deletes every non-favourite.
- MP3 files carry the title, description, lyrics, BPM, seed and a generated cover (ID3v2.3).
- Lyrics helper: buttons to insert [Verse], [Chorus]…, and a warning when the lyrics are too long for the duration.
- Low-VRAM mode is on by default (needed in Safari on a 16 GB Mac); the choice is remembered.
- Language and colour theme live in the settings menu (gear icon, top right).
- "Console" interface: tracks are lanes with large waveforms, the composer is a dock at the bottom (Style, Lyrics and Advanced tabs, settings as small controls, Cmd/Ctrl+Enter to generate). The top bar shows the model state and the playback time. The dock can be collapsed; on phones it joins the page flow.
- Engine patch: `vendor/ace.worker.js` now accepts `input.num_inference_steps` (the original always used 8; 8 is still the default).
- Speed setting (Advanced tab): Quality (8 steps), Balanced (6) or Fast (4), remembered; the time estimate is learned per speed. The old "prompt adherence" (guidance) slider was removed: the turbo model ignores it.
- After a failed take the engine unloads the model; the interface now says so and offers to load it again.
- Takes of one request stay grouped for A/B across page reloads (older mixed groups are split on load).
- Backup (Settings): saves every track, its settings and favourites to one ZIP (WAV files plus `rubato.json`, see `backup.js`); restoring skips tracks that are already there.
- Compatibility check before the 10.7 GB download: WebGPU, browser storage, reported memory, phones and software rendering. Graphics memory can't be read from a web page.
- Examples in `examples/`: MP3 files made with the app at 8 steps, with their settings and waveforms in `examples.json`.
- Sound editor (track menu): trim, fades and loudness matching (ITU-R BS.1770, -14 LUFS, peaks kept under -1 dBFS), see `audio-edit.js`. Edits are stored as settings; the original audio is never changed.
- Installable, opens offline, and updates all files at once: `sw.js` keeps one complete version, checked file by file against fingerprints, and `pwa.js` offers the next one when nothing is running. **Before each release run `python3 tools/release.py`** (it writes the fingerprints; without it nobody gets the update). On `localhost` the offline copy is off unless the address contains `?sw`. Icons come from `tools/icons.py`.
- Security: a Content Security Policy lets only this site's own files run; the font (`fonts/`) and MP3 encoder are bundled, so the page contacts no third party except Hugging Face for the model. Backups are treated as untrusted (types, ranges and sizes are checked). Pages at the same address (`*.github.io/other-repo`) share this browser storage: a service worker there must delete only its own caches.
