# Rubato

Text-to-music in the browser. Describe a song, add lyrics if you like, and
[ACE-Step v1.5 XL turbo](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers)
generates it on your own graphics card with WebGPU. There is no server and no account:
your descriptions, lyrics and tracks stay in your browser.

**Try it: https://serger92.github.io/rubato/**

## Requirements

- A computer with a recent graphics card, and Chrome or Edge 113+ or Safari 26+. Phones and tablets will very probably not run the model.
- About 10.7 GB for the model, downloaded from Hugging Face the first time and then kept in the browser's cache.
- Low-VRAM mode is on by default. It keeps the weights in system memory, which is slower but needs less graphics memory, and it requires the whole model to fit in the browser's storage.

The app checks what it can (WebGPU, storage, reported memory, software rendering) before the download. Graphics memory can't be read from a web page.

## Features

**Creating**
- Description, lyrics, language, length (10 to 240 seconds), tempo, key, time signature and seed.
- Tags for genre, mood, instruments, voice and production that build the description, written in English for the model.
- Lyrics helper: buttons for [Verse], [Chorus]…, and a warning when the lyrics are too long for the length.
- Speed setting: Quality (8 steps), Balanced (6) or Fast (4).
- 1 to 4 takes at once. With a fixed seed they use seed, seed+1, …
- Queue: add jobs while another one runs, with the time left estimated from your machine's own speed.
- Five example tracks made with the app, whose settings can be reused.

**Listening and editing**
- Waveform for each track; click or drag to seek.
- A/B compare: switch between takes of the same request at the same moment.
- Sound editor: trim, fades and loudness matching (ITU-R BS.1770, -14 LUFS, peaks kept under -1 dBFS). The original audio is never changed.

**Keeping**
- Tracks are saved in the browser. Search, favourites, renaming, and 8 seconds to undo a deletion.
- Download as 16-bit WAV, or as 192 kbps MP3 with title, description, lyrics, tempo, seed and a generated cover.
- Backup: every track, its settings and favourites in one ZIP that also opens without Rubato. Restoring skips tracks that are already there.

**The app**
- English and French, five colour themes.
- Installable, and opens offline after the first visit. Generating offline also needs the model in the cache (not tested yet).
- In Safari, an app added to the Dock has its own storage: move your tracks with a backup, and expect the model to be downloaded again.

## Privacy and security

- The page itself loads only files from this site. The engine contacts Hugging Face, for the model and its GPU code.
- A Content Security Policy blocks inline scripts and other sites in the page. The engine's worker is not covered by it, because it needs Hugging Face.
- Backups are treated as untrusted: types, ranges and sizes are checked.
- All sites under the same address (`serger92.github.io/…`) share one browser storage. A service worker on any of them must delete only its own caches.

## Run it locally

There is nothing to build. Any static server works (WebGPU needs `localhost` or HTTPS):

    python3 -m http.server 8765 --bind 127.0.0.1

Then open http://localhost:8765. Keep to one address: browsers store tracks separately for `localhost` and `127.0.0.1`.

The offline copy is off on `localhost`, so that edits show up at once. Add `?sw` to the address to test it.

## Release

    python3 tools/release.py

Run this after any change to the app's files, then commit and push to `main`; GitHub Pages does the rest.
The script writes a fingerprint of each file into `sw.js`. Without it, returning visitors don't get the update.
A new version replaces all files at once, when the visitor accepts it or has closed every Rubato window.

## Files

| Path | Role |
| --- | --- |
| `index.html`, `style.css`, `theme.js` | Page, styles, and the saved theme applied before first paint |
| `app.js` | Interface, queue, tracks, player and exports |
| `i18n.js` | English and French text |
| `audio-edit.js` | Trim, fades and loudness |
| `backup.js` | Backup and restore |
| `sw.js`, `pwa.js`, `manifest.webmanifest` | Offline copy, updates and installation |
| `examples/` | Example tracks, with their settings and waveforms in `examples.json` |
| `fonts/`, `icons/` | Archivo font, app icons |
| `tools/` | `release.py` (see above) and `icons.py`, which draws the icons |
| `vendor/` | Engine and MP3 encoder |

`vendor/worker-shim.js` wraps the engine so that finished audio arrives as raw bytes instead of a Blob:
large Blobs can become unreadable when browser storage is full, as it can be once the model is cached.

## Credits and licences

- Model: [ACE-Step v1.5 XL turbo](https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers) (MIT).
- Engine: `vendor/ace.worker.js` comes from the [Songpress Studio](https://huggingface.co/spaces/webml-community/songpress-studio) Space (Apache-2.0), with one change: the number of steps can be set.
- MP3 encoder: [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) 1.2.7 (LGPL-3.0), unmodified.
- Font: [Archivo](https://github.com/Omnibus-Type/Archivo) (SIL Open Font License 1.1).

Details and licence texts are in `vendor/NOTICE.md`, `vendor/` and `fonts/OFL.txt`.
