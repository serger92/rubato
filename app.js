// Rubato — UI around the ACE-Step v1.5 XL turbo WebGPU worker.
// Worker protocol (vendor/ace.worker.js, wrapped by vendor/worker-shim.js):
//   → {action:'load', offload}            ← {type:'loading', phase, component, bytes, ratio, fromCache, speed}
//   → {action:'generate', input, seed}    ← {type:'generation', stage, step, total}
//   → {action:'unload'} / {action:'cancel'}
//   ← {type:'complete', buffer} | {type:'error', message} | {type:'cancelled'} | {type:'retry', attempt}

import { t, num, lang, setLang, applyI18n, onLangChange } from "./i18n.js";
import { makeBackup, readBackup } from "./backup.js";
import * as AE from "./audio-edit.js";
import { initPwa, syncUpdate, syncInstall } from "./pwa.js";

const $ = (id) => document.getElementById(id);
const TOTAL_GB = 10.7;

// ---------- themes ----------
const THEMES = [
  { id: "nocturne", bg: "#0f1026", a1: "#8b7cff", a2: "#3fd0ff" },
  { id: "lagoon", bg: "#071c1f", a1: "#2ee6c5", a2: "#ff9a7a" },
  { id: "neon", bg: "#1d0b1b", a1: "#ff4f9a", a2: "#ffc145" },
  { id: "glacier", bg: "#e9eef7", a1: "#2f5bff", a2: "#00b3a4" },
  { id: "lilac", bg: "#f1ebfb", a1: "#7a3cff", a2: "#ff5fae" },
];
const redrawers = new Set(); // waveforms to repaint when the theme changes

function setTheme(id) {
  document.documentElement.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--top").trim();
  try { localStorage.setItem("tapeloop.theme", id); } catch {}
  for (const b of $("themes").children) b.setAttribute("aria-checked", String(b.dataset.themeId === id));
  requestAnimationFrame(() => { for (const fn of redrawers) fn(); paintRanges(); });
}
for (const th of THEMES) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "theme-opt"; b.role = "radio"; b.dataset.themeId = th.id;
  b.innerHTML = `<span class="swatch" aria-hidden="true"></span><span data-i18n="theme.${th.id}"></span>`;
  b.style.cssText = `--s1:${th.a1};--s2:${th.a2};--sbg:${th.bg}`;
  b.onclick = () => setTheme(th.id);
  $("themes").append(b);
}

// ---------- settings menu ----------
{
  const btn = $("settingsBtn"), panel = $("settingsPanel");
  const open = (yes) => {
    if (yes) panel.style.top = `${btn.getBoundingClientRect().bottom + 10}px`;
    panel.hidden = !yes; btn.setAttribute("aria-expanded", String(yes));
    if (yes) panel.querySelector('[aria-checked="true"]')?.focus();
  };
  btn.onclick = () => open(panel.hidden);
  document.addEventListener("pointerdown", (e) => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) open(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { open(false); btn.focus(); } });
}

// ---------- speed (diffusion steps), remembered ----------
try { const v = localStorage.getItem("tapeloop.steps"); if (["4", "6", "8"].includes(v)) $("steps").value = v; } catch {}
$("steps").addEventListener("change", () => { try { localStorage.setItem("tapeloop.steps", $("steps").value); } catch {} renderQueue(); });

// ---------- low-VRAM mode: on by default, remembered ----------
try { const v = localStorage.getItem("tapeloop.offload"); if (v != null) $("offload").checked = v === "1"; } catch {}
$("offload").addEventListener("change", () => { try { localStorage.setItem("tapeloop.offload", $("offload").checked ? "1" : "0"); } catch {} });

// ---------- language ----------
for (const b of $("langSeg").children) b.onclick = () => setLang(b.dataset.lang);
function markLang() { for (const b of $("langSeg").children) b.setAttribute("aria-checked", String(b.dataset.lang === lang)); }

// ---------- status lines (re-rendered on language change) ----------
const status = {};
function show(id, fn, kind) {
  status[id] = { fn, kind };
  const el = $(id);
  el.textContent = fn ? fn() : "";
  el.classList.toggle("error", kind === "error");
  el.classList.toggle("warn", kind === "warn");
}

// ---------- presets ----------
const PRESETS = [
  { id: "lofi", prompt: "Warm lo-fi hip hop instrumental, dusty Rhodes chords, soft vinyl crackle, lazy swung drums and a round upright bass.", lyrics: "[Instrumental]", duration: 45, bpm: 78, key: "Eb major" },
  { id: "indie", prompt: "Bright indie pop with jangly guitars, a bouncy bassline and a clear, breathy female vocal. Handclaps in the chorus.", lyrics: "[Verse]\nSaturday light on the kitchen floor\nYou hum a song I've heard before\nCoffee's cold but we don't mind\nWe left the week somewhere behind\n\n[Chorus]\nOh, stay a little longer\nThe sun is getting stronger\nNothing on the list today\nBut you and me and the radio play", duration: 60, bpm: 118, key: "G major" },
  { id: "chanson", prompt: "Intimate French chanson, nylon guitar and accordion, a warm male baritone close to the mic, brushed snare.", lyrics: "[Verse]\nSur le quai la pluie s'attarde\nTon parapluie, le mien qui garde\nUn peu de nous dans la lumière\nDes réverbères d'hier\n\n[Chorus]\nReste encore, reste un peu\nLa nuit est douce pour nous deux", duration: 60, bpm: 92, key: "A minor", lang: "fr" },
  { id: "cinematic", prompt: "Epic cinematic orchestral build, low string ostinato, booming taiko drums, soaring brass theme and a choir in the final section.", lyrics: "[Instrumental]", duration: 90, bpm: 100, key: "D minor" },
  { id: "synthwave", prompt: "Retro synthwave instrumental, pulsing arpeggiated bass, gated reverb snare, shimmering pads and a wide detuned lead melody.", lyrics: "[Instrumental]", duration: 60, bpm: 104, key: "F# minor" },
];
for (const p of PRESETS) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "chip-btn"; b.dataset.i18n = `preset.${p.id}`;
  b.onclick = () => fill(p);
  $("presetList").append(b);
}
const KEYS = ["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"].flatMap(k => [`${k} major`, `${k} minor`]);
$("keys").innerHTML = KEYS.map(k => `<option value="${k}">`).join("");

// ---------- worker plumbing ----------
let worker = null;
let pending = null; // {resolve, reject, onProgress, action}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./vendor/worker-shim.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    if (!pending) return;
    const p = pending;
    if (data.type === "complete") { pending = null; p.resolve(data.buffer ?? data.blob); }
    else if (data.type === "error") { pending = null; p.reject(new Error(data.message)); }
    else if (data.type === "cancelled") { pending = null; p.reject(new DOMException("Cancelled", "AbortError")); }
    else p.onProgress?.(data);
  };
  worker.onerror = (e) => {
    const p = pending; pending = null; killWorker();
    p?.reject(new Error(e.message || "The model worker crashed."));
  };
  return worker;
}
function killWorker() { worker?.terminate(); worker = null; }
function call(msg, onProgress) {
  return new Promise((resolve, reject) => {
    if (pending) return reject(new Error("The model is busy."));
    pending = { resolve, reject, onProgress, action: msg.action };
    getWorker().postMessage(msg);
  });
}
function cancel() {
  if (!pending) return;
  const action = pending.action;
  worker.postMessage({ action: "cancel" });
  // A load can take a while to notice; force-stop it if it doesn't.
  if (action === "load") setTimeout(() => {
    if (pending?.action === "load") { const p = pending; pending = null; killWorker(); p.reject(new DOMException("Cancelled", "AbortError")); }
  }, 2000);
}

// ---------- state ----------
let state = "idle"; // idle | loading | ready | generating

function setState(s) {
  state = s;
  document.body.classList.toggle("busy", s === "loading" || s === "generating");
  const load = $("loadBtn"), gen = $("genBtn");
  load.textContent = t({ idle: needsAck() ? "model.loadAnyway" : "model.load", loading: "model.cancel", ready: "model.unload", generating: "model.unload" }[s]);
  load.disabled = s === "generating" || load.dataset.blocked === "1";
  load.classList.toggle("stop", s !== "idle");
  $("modelDot").className = "dot " + ({ loading: "loading", ready: "ready", generating: "ready" }[s] ?? "");
  $("offload").disabled = s !== "idle";
  gen.disabled = !(s === "ready" || s === "generating");
  $("genLabel").textContent = t(s === "generating" ? "gen.add" : "gen.generate");
  $("genKbd").textContent = /Mac|iP(hone|ad)/.test(navigator.platform) ? "⌘ ↵" : "Ctrl ↵";
  $("stopBtn").hidden = s !== "generating";
  $("lcdModel").textContent = t(`lcd.${s}`);
  $("lcdVram").hidden = !$("offload").checked;
  $("modelPanel").classList.toggle("compact", s === "ready" || s === "generating");
  $("compat").hidden = s !== "idle" || !$("compat").children.length;
  syncUpdate();
}

function bar(el, ratio) {
  el.hidden = ratio == null;
  if (ratio == null) return;
  el.classList.toggle("indet", ratio < 0);
  el.firstElementChild.style.width = ratio < 0 ? "" : `${Math.round(ratio * 100)}%`;
}

async function checkWebGPU() {
  if (!("gpu" in navigator)) return () => t("gpu.none");
  try {
    const a = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
    if (!a) return () => t("gpu.noAdapter");
    softwareGpu = !!(a.info?.isFallbackAdapter ?? a.isFallbackAdapter);
  } catch (e) { return () => t("gpu.failed", { msg: e.message }); }
  return null;
}

// ---------- compatibility check, before the 10.7 GB download ----------
// Warnings need a second click ("Load anyway"), except on a machine where a track was already made.
const WORKED_KEY = "tapeloop.worked";
const isPhone = navigator.userAgentData?.mobile ?? (/Android|iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)); // iPads claim to be Macs
let softwareGpu = false, compat = [], compatAck = false, compatSeq = 0;
const needsAck = () => !compatAck && compat.some(c => c.level === "warn");

async function checkCompat() {
  const seq = ++compatSeq, found = [];
  let worked = false;
  try { worked = localStorage.getItem(WORKED_KEY) === "1"; } catch {}
  if (isPhone) found.push({ level: "warn", key: "compat.phone" });
  if (softwareGpu) found.push({ level: "warn", key: "compat.software" });
  if (navigator.deviceMemory < 8) found.push({ level: "warn", key: "compat.memory", args: { n: navigator.deviceMemory } });
  let cached = false;
  try {
    const { usage = 0, quota } = await navigator.storage.estimate();
    const need = TOTAL_GB * 1e9;
    cached = usage > need * 0.95;
    if (quota && !cached && quota < need && !isPhone) // what's stored so far is part of the model or small next to it
      found.push($("offload").checked
        ? { level: "warn", key: "compat.space", args: { quota: num(quota / 1e9, 1), total: num(TOTAL_GB, 1) } }
        : { level: "info", key: "compat.noCache", args: { quota: num(quota / 1e9, 1), total: num(TOTAL_GB, 1) } });
  } catch {}
  if (seq !== compatSeq) return;
  if (worked) compatAck = true;
  if (!found.some(c => c.level === "warn")) found.unshift({ level: "ok", key: "compat.ok" });
  compat = worked && (cached || found[0].level === "ok") ? found.filter(c => c.level === "info") : found;
  renderCompat();
}
function renderCompat() {
  $("compat").replaceChildren(...compat.map(c => {
    const li = document.createElement("li"); li.className = c.level; li.textContent = t(c.key, c.args); return li;
  }));
  setState(state);
}

// ---------- load / unload ----------
$("loadBtn").onclick = async () => {
  if (state === "loading") return cancel();
  compatAck = true;
  if (state === "ready") {
    setState("loading");
    show("modelStatus", () => t("model.unloading"));
    try { await call({ action: "unload" }); } catch {}
    killWorker();
    show("modelStatus", () => t("model.unloaded"));
    show("genDetail", () => t("gen.needModel"));
    return setState("idle");
  }
  setState("loading");
  show("modelStatus", () => t("model.checking"));
  show("loadDetail", null);
  bar($("loadBar"), -1);
  try {
    await call({ action: "load", offload: $("offload").checked }, (m) => {
      if (m.type === "retry") { show("loadDetail", () => t("model.retry", { n: m.attempt })); return; }
      if (m.type !== "loading") return;
      if (m.phase === "init") { show("modelStatus", () => t("model.starting")); return; }
      const verb = m.fromCache ? "model.reading" : m.phase === "download" ? "model.downloading" : "model.preparing";
      const comp = m.component;
      show("modelStatus", () => t(verb, { part: t(`part.${comp}`) }));
      const done = num(m.bytes / 1e9, 2), total = num(TOTAL_GB, 1);
      const speed = m.speed && !m.fromCache ? num(m.speed / 1e6, 1) : null;
      show("loadDetail", () => speed ? t("model.speed", { done, total, speed }) : t("model.bytes", { done, total }));
      bar($("loadBar"), m.ratio ?? -1);
    });
    show("modelStatus", () => t("model.ready"));
    show("loadDetail", null);
    bar($("loadBar"), null);
    show("genDetail", () => t("gen.ready"));
    setState("ready");
    pump();
  } catch (e) {
    killWorker();
    bar($("loadBar"), null);
    if (e.name === "AbortError") { show("modelStatus", () => t("model.cancelled")); show("loadDetail", null); }
    else {
      show("modelStatus", () => e.message, "error");
      show("loadDetail", $("offload").checked ? null : () => t("model.tryLowVram"));
    }
    setState("idle");
  }
};

// ---------- form ----------
const randSeed = () => Math.floor(Math.random() * 2 ** 31);
$("dice").onclick = () => { $("seed").value = randSeed(); };

function readInput() {
  const bpm = $("bpm").value ? Math.round(Number($("bpm").value)) : undefined;
  const input = {
    prompt: $("prompt").value.trim(),
    lyrics: $("lyrics").value.trim() || "[Instrumental]",
    vocal_language: $("lang").value,
    audio_duration: Number($("duration").value),
    shift: Number($("shift").value),
    num_inference_steps: Number($("steps").value) || 8,
  };
  if (bpm) input.bpm = bpm;
  if ($("keyscale").value.trim()) input.keyscale = $("keyscale").value.trim();
  if ($("timesig").value) input.timesignature = $("timesig").value;
  return input;
}

function fill(p) {
  $("prompt").value = p.prompt;
  $("lyrics").value = p.lyrics ?? "[Instrumental]";
  $("duration").value = p.audio_duration ?? p.duration ?? 60;
  $("bpm").value = p.bpm ?? "";
  $("keyscale").value = p.keyscale ?? p.key ?? "";
  $("timesig").value = p.timesignature ?? "";
  $("lang").value = p.vocal_language ?? p.lang ?? "en";
  if (p.num_inference_steps) $("steps").value = String(p.num_inference_steps);
  if (p.shift) $("shift").value = p.shift;
  syncOutputs();
  markTags();
  updateLyricsCount();
}
function syncOutputs() {
  $("durOut").textContent = t("field.seconds", { n: Number($("duration").value) });
  $("shOut").textContent = num(Number($("shift").value));
  paintRanges();
}
function paintRanges() {
  for (const r of document.querySelectorAll("input[type=range]"))
    r.style.setProperty("--p", `${((r.value - r.min) / (r.max - r.min)) * 100}%`);
}
["duration", "shift"].forEach(id => $(id).addEventListener("input", syncOutputs));

// ---------- tags: build the description by clicking ----------
// [prompt text (English, what the model reads), French label]
const TAGS = {
  genre: [["pop", "Pop"], ["rock", "Rock"], ["hip hop", "Hip-hop"], ["lo-fi", "Lo-fi"], ["jazz", "Jazz"], ["house", "House"],
    ["techno", "Techno"], ["synthwave", "Synthwave"], ["ambient", "Ambient"], ["folk", "Folk"], ["funk", "Funk"], ["reggae", "Reggae"],
    ["R&B", "R&B"], ["metal", "Métal"], ["bossa nova", "Bossa nova"], ["orchestral", "Orchestral"], ["French chanson", "Chanson française"]],
  mood: [["upbeat", "Joyeux"], ["melancholic", "Mélancolique"], ["dreamy", "Rêveur"], ["energetic", "Énergique"], ["calm", "Calme"],
    ["dark", "Sombre"], ["romantic", "Romantique"], ["epic", "Épique"], ["nostalgic", "Nostalgique"], ["groovy", "Groovy"]],
  inst: [["piano", "Piano"], ["acoustic guitar", "Guitare acoustique"], ["electric guitar", "Guitare électrique"], ["bass guitar", "Basse"],
    ["drums", "Batterie"], ["808 bass", "Basse 808"], ["strings", "Cordes"], ["synthesizer", "Synthétiseur"], ["brass", "Cuivres"],
    ["saxophone", "Saxophone"], ["violin", "Violon"], ["accordion", "Accordéon"], ["flute", "Flûte"], ["Rhodes", "Rhodes"]],
  voice: [["female vocal", "Voix féminine"], ["male vocal", "Voix masculine"], ["duet", "Duo"], ["choir", "Chœur"],
    ["rap vocals", "Rap"], ["instrumental", "Instrumental"]],
  prod: [["vinyl crackle", "Craquements de vinyle"], ["lots of reverb", "Beaucoup de réverb"], ["live recording", "Enregistrement live"],
    ["punchy mix", "Mix percutant"], ["minimal", "Minimaliste"], ["slow build", "Montée progressive"]],
};
const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const tagRe = (text) => new RegExp(`(?<![\\p{L}\\p{N}-])${escRe(text)}(?![\\p{L}\\p{N}-])`, "iu");
const hasTag = (prompt, text) => tagRe(text).test(prompt);

function toggleTag(text) {
  const el = $("prompt");
  let p = el.value.trim();
  if (hasTag(p, text)) {
    const re = tagRe(text);
    p = p.replace(new RegExp(`\\s*,\\s*${re.source}`, "iu"), "")   // ", tag"
         .replace(new RegExp(`${re.source}\\s*,\\s*`, "iu"), "")   // "tag, "
         .replace(re, "")
         .replace(/\s{2,}/g, " ").replace(/^[\s,]+|[\s,]+$/g, "");
    if (p) p = p[0].toUpperCase() + p.slice(1);
  } else {
    p = p.replace(/[\s.,;]+$/, "");
    p = p ? `${p}, ${text}` : text[0].toUpperCase() + text.slice(1);
  }
  el.value = p;
  el.dispatchEvent(new Event("input"));
}

function renderTags() {
  const box = $("tagGroups");
  box.replaceChildren(...Object.entries(TAGS).map(([group, list]) => {
    const row = document.createElement("div");
    row.className = "tag-row";
    const h = document.createElement("span");
    h.className = "tag-group"; h.textContent = t(`tags.${group}`);
    const wrap = document.createElement("div");
    wrap.className = "tag-list";
    wrap.append(...list.map(([text, fr]) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tag"; b.dataset.text = text;
      b.textContent = lang === "fr" ? fr : text[0].toUpperCase() + text.slice(1);
      b.onclick = () => toggleTag(text);
      return b;
    }));
    row.append(h, wrap);
    return row;
  }));
  markTags();
}
function markTags() {
  const p = $("prompt").value;
  for (const b of document.querySelectorAll("#tagGroups .tag")) b.setAttribute("aria-pressed", String(hasTag(p, b.dataset.text)));
}
$("prompt").addEventListener("input", markTags);

// ---------- queue ----------
// Each job is a snapshot of the form: settings + the seeds of its variations.
const queue = [];
let current = null;
let jobId = 0;

$("form").onsubmit = (ev) => {
  ev.preventDefault();
  if (state !== "ready" && state !== "generating") return;
  if (!$("prompt").value.trim()) return $("prompt").focus();
  const input = readInput();
  const count = Number($("variants").value) || 1;
  // A fixed seed gives seed, seed+1, … so a batch is reproducible; otherwise random seeds.
  const base = $("seed").value === "" ? null : Number($("seed").value);
  const seeds = Array.from({ length: count }, (_, i) => base === null ? randSeed() : (base + i) % 2 ** 31);
  queue.push({ id: ++jobId, t0: Date.now(), input, seeds, title: titleFrom(input.prompt) });
  askNotify();
  renderQueue();
  pump();
};

$("stopBtn").onclick = () => { if (current) { current.stopped = true; cancel(); } };
$("clearQueue").onclick = () => { queue.length = 0; renderQueue(); };

const X_ICON = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
function renderQueue() {
  $("queue").replaceChildren(...queue.map((job, i) => {
    const li = document.createElement("li");
    const n = job.seeds.length;
    li.innerHTML = `<span class="qpos">${i + 1}</span><span class="qtitle"></span>
      <span class="chips"><span class="chip"></span><span class="chip"></span></span>
      <button type="button" class="icon-btn">${X_ICON}</button>`;
    li.querySelector(".qtitle").textContent = job.title;
    const [c1, c2] = li.querySelectorAll(".chip");
    c1.textContent = t("track.secs", { n: job.input.audio_duration });
    c2.textContent = n > 1 ? t("queue.vars", { n }) : t("track.seed", { s: String(job.seeds[0]) });
    const x = li.querySelector("button");
    x.title = t("queue.remove"); x.setAttribute("aria-label", x.title);
    x.onclick = () => { queue.splice(queue.indexOf(job), 1); renderQueue(); };
    return li;
  }));
  $("queueBtn").hidden = !queue.length;
  if (!queue.length) { $("queueBox").hidden = true; $("queueBtn").setAttribute("aria-expanded", "false"); }
  const eta = queue.length ? queueEta() : null;
  $("queueCount").textContent = eta ? t("queue.countEta", { n: queue.length, t: fmtDur(eta) }) : t("queue.count", { n: queue.length });
}

async function pump() {
  if (current || state !== "ready" || !queue.length) return;
  current = queue.shift();
  renderQueue();
  setState("generating");
  const job = current, count = job.seeds.length, tJob = performance.now();
  let made = 0, fatal = false;
  try {
    for (let i = 0; i < count && !job.stopped; i++) {
      const head = () => count > 1 ? `${job.title}, ${t("gen.take", { i: i + 1, n: count })}: ` : `${job.title}: `;
      show("genDetail", () => head() + t("gen.preparing") + "…");
      bar($("genBar"), count > 1 ? i / count : -1);
      const t0 = performance.now(), cold = !warm;
      startEta(estimate(job.input.audio_duration, cold, job.input.num_inference_steps ?? 8), t0);
      const raw = await call({ action: "generate", input: job.input, seed: job.seeds[i] }, (m) => {
        if (m.type !== "generation") return;
        const stage = m.stage;
        if (m.total) {
          const { step, total } = m;
          show("genDetail", () => `${head()}${t(`stage.${stage}`)}, ${t("gen.step", { s: step, t: total })}`);
          const r = (i + step / total) / count;
          bar($("genBar"), r);
          tabProgress(r);
        } else {
          show("genDetail", () => `${head()}${t(`stage.${stage}`)}…`);
        }
      });
      const secs = Number(((performance.now() - t0) / 1000).toFixed(1));
      recordSpeed(job.input.audio_duration, secs, cold, job.input.num_inference_steps ?? 8);
      warm = true;
      stopEta();
      const wav = await toPcm16Wav(raw);
      await addTrack({
        id: `${Date.now()}-${job.seeds[i]}`, createdAt: Date.now(), title: job.title,
        input: job.input, seed: job.seeds[i], secs, batch: count > 1 ? `b${job.id}-${job.t0}` : null,
        variation: count > 1 ? `${i + 1}/${count}` : null,
        wav: await blobBytes(wav),
      }, { autoplay: made === 0 && !anyPlaying() && !$("editor").open });
      made++;
      try { localStorage.setItem(WORKED_KEY, "1"); } catch {}
    }
    const s = Number(((performance.now() - tJob) / 1000).toFixed(1));
    show("genDetail", job.stopped ? () => made ? t("gen.stoppedKept", { n: made }) : t("gen.stopped")
      : count > 1 ? () => t("gen.doneN", { n: made, s }) : () => t("gen.done", { s }));
  } catch (e) {
    if (e.name === "AbortError") show("genDetail", () => made ? t("gen.stoppedKept", { n: made }) : t("gen.stopped"));
    else if (/unavailable in local storage|could not be cached/i.test(e.message)) show("genDetail", () => t("gen.noCache"), "error");
    else if (/instance reference|device (was )?lost|GPUDevice|out of memory/i.test(e.message)) show("genDetail", () => t("gen.gpuLost"), "error");
    else show("genDetail", () => e.message, "error");
    // The engine unloads the model after any failed generation (and the worker may have died),
    // so the model must be loaded again before the next take.
    fatal = e.name !== "AbortError";
  }
  stopEta();
  current = null;
  bar($("genBar"), null);
  if (made) announce(made, job.title);
  tabProgress(null);
  if (fatal) {
    show("modelStatus", () => t(queue.length ? "model.crashedQueue" : "model.crashed"), "error");
    return setState("idle");
  }
  setState("ready");
  pump();
}

// ---------- time estimates ----------
// Seconds of compute per second of audio, measured on this machine. The first
// generation after loading ("cold") is much slower than the next ones ("warm").
let warm = false;
const SPEED_KEY = "tapeloop.speed";
function speedSamples() { try { return JSON.parse(localStorage.getItem(SPEED_KEY)) || []; } catch { return []; } }
function recordSpeed(d, s, cold, steps = 8) {
  if (!(d > 0 && s > 0)) return;
  const a = speedSamples(); a.push({ d, s, cold, steps });
  try { localStorage.setItem(SPEED_KEY, JSON.stringify(a.slice(-30))); } catch {}
}
const median = (xs) => { const v = [...xs].sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
function estimate(d, cold, steps = 8) {
  const all = speedSamples();
  const same = all.filter(x => (x.steps ?? 8) === steps);
  const pool = same.length ? same : all;
  const rate = (c) => median(pool.filter(x => !!x.cold === c).map(x => x.s / x.d));
  let r = rate(cold) ?? rate(!cold); // no guessing a warm/cold ratio: it varies a lot between machines
  if (r == null) return null;
  // No sample at this speed yet: scale by the step count (denoising is roughly half the work).
  if (!same.length) { const ref = median(all.map(x => x.steps ?? 8)) || 8; r *= 0.5 + 0.5 * steps / ref; }
  return r * d;
}
function fmtDur(sec) {
  sec = Math.max(1, Math.round(sec));
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60), r = sec % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
}
function queueEta() {
  let total = 0;
  for (const [k, job] of queue.entries()) for (const [j] of job.seeds.entries()) {
    const e = estimate(job.input.audio_duration, !warm && !current && k === 0 && j === 0, job.input.num_inference_steps ?? 8);
    if (e == null) return null;
    total += e;
  }
  return total;
}
let etaTimer = 0;
function startEta(est, t0) {
  stopEta();
  if (est == null) return;
  const tick = () => {
    const left = est - (performance.now() - t0) / 1000;
    show("genEta", () => left > 2 ? t("eta.left", { t: fmtDur(left) }) : t("eta.almost"));
  };
  tick();
  etaTimer = setInterval(tick, 1000);
}
function stopEta() { clearInterval(etaTimer); etaTimer = 0; show("genEta", null); }

// ---------- tab title & notifications ----------
let readyUnseen = 0, askedNotify = false;
function tabProgress(r) {
  if (r == null) { document.title = readyUnseen ? t(readyUnseen === 1 ? "title.ready1" : "title.ready", { n: readyUnseen }) : "Rubato"; return; }
  document.title = `(${Math.round(r * 100)}%) Rubato`;
}
function announce(n, title) {
  if (!document.hidden && document.hasFocus()) return;
  readyUnseen += n;
  if ("Notification" in window && Notification.permission === "granted") {
    try {
      const note = new Notification(t(readyUnseen > 1 ? "notify.many" : "notify.one", { n: readyUnseen }), { body: title, tag: "tapeloop", renotify: true });
      note.onclick = () => { window.focus(); note.close(); };
    } catch {}
  }
}
function seen() { if (document.hidden) return; readyUnseen = 0; if (!current) tabProgress(null); }
document.addEventListener("visibilitychange", seen);
addEventListener("focus", seen);
async function askNotify() {
  if (askedNotify || !("Notification" in window) || Notification.permission !== "default") return;
  askedNotify = true;
  try { await Notification.requestPermission(); } catch {}
}

const anyPlaying = () => [...document.querySelectorAll(".track audio")].some(a => !a.paused);

// ---------- audio helpers ----------
function titleFrom(prompt) {
  const STOP = new Set(["with", "and", "the", "from", "into", "over", "that", "then", "this", "very", "some", "avec", "dans", "pour", "sans", "sous", "une", "des"]);
  const w = prompt.replace(/[^\p{L}\p{N}\s-]/gu, "").split(/\s+/).filter(x => x.length > 3 && !STOP.has(x.toLowerCase()));
  return w.slice(0, 3).map(s => s[0].toUpperCase() + s.slice(1).toLowerCase()).join(" ") || "Untitled";
}

// The worker returns 32-bit float WAV, which some browsers' media players reject.
// Re-encode as 16-bit PCM WAV: plays everywhere and is half the size.
async function toPcm16Wav(src) {
  const buf = src instanceof ArrayBuffer ? src : await src.arrayBuffer();
  const blob = src instanceof ArrayBuffer ? Object.assign(new Blob([src], { type: "audio/wav" }), { __bytes: src }) : src;
  const v = new DataView(buf);
  if (v.getUint32(0, false) !== 0x52494646 || v.getUint16(20, true) !== 3) return blob; // not float WAV
  const ch = v.getUint16(22, true), sr = v.getUint32(24, true);
  let off = 12, dataOff = -1, dataLen = 0;
  while (off + 8 <= buf.byteLength) {
    const id = v.getUint32(off, false), len = v.getUint32(off + 4, true);
    if (id === 0x64617461) { dataOff = off + 8; dataLen = Math.min(len, buf.byteLength - dataOff); break; }
    off += 8 + len + (len & 1);
  }
  if (dataOff < 0) return blob;
  const n = dataLen >> 2, out = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o, s) => { for (let i = 0; i < 4; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); out.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * ch * 2, true); out.setUint16(32, ch * 2, true);
  out.setUint16(34, 16, true); str(36, "data"); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const x = Math.max(-1, Math.min(1, v.getFloat32(dataOff + i * 4, true)));
    out.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  const pcm = new Blob([out.buffer], { type: "audio/wav" });
  pcm.__bytes = out.buffer;
  return pcm;
}
const blobBytes = (b) => b.__bytes ?? b.arrayBuffer();

// Prefer a blob: URL; if the browser can't read the Blob back (blob storage
// full, e.g. after caching the 10.7 GB model), fall back to a data: URL.
async function urlFromBytes(bytes, type) {
  const blob = new Blob([bytes], { type });
  try { await blob.arrayBuffer(); return URL.createObjectURL(blob); }
  catch { return dataUrl(new Uint8Array(bytes), type); }
}
function dataUrl(u8, type) {
  const out = [], STEP = 0x8000 * 3; // a multiple of 3, so the base64 pieces join cleanly
  for (let i = 0; i < u8.length; i += STEP) {
    let bin = "";
    for (let j = i, end = Math.min(i + STEP, u8.length); j < end; j += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(j, Math.min(j + 0x8000, end)));
    out.push(btoa(bin));
  }
  return `data:${type};base64,${out.join("")}`;
}
function download(url, name) {
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
}

// ---------- MP3 export (lamejs, loaded on first use) ----------
const LAME_URL = "./vendor/lamejs.js"; // @breezystack/lamejs 1.2.7
let lame;
async function wavToMp3(wav, onProgress, kbps = 192) {
  lame ??= import(LAME_URL);
  const { Mp3Encoder } = await lame;
  const v = new DataView(wav);
  const ch = v.getUint16(22, true), sr = v.getUint32(24, true);
  const pcm = new Int16Array(wav, 44, (wav.byteLength - 44) >> 1);
  const frames = pcm.length / ch;
  const left = new Int16Array(frames), right = ch > 1 ? new Int16Array(frames) : null;
  for (let i = 0; i < frames; i++) { left[i] = pcm[i * ch]; if (right) right[i] = pcm[i * ch + 1]; }
  const enc = new Mp3Encoder(ch > 1 ? 2 : 1, sr, kbps);
  const chunks = [], STEP = 1152 * 64;
  for (let i = 0; i < frames; i += STEP) {
    const l = left.subarray(i, i + STEP), r = right?.subarray(i, i + STEP);
    const out = r ? enc.encodeBuffer(l, r) : enc.encodeBuffer(l);
    if (out.length) chunks.push(new Uint8Array(out));
    onProgress?.(Math.min(1, (i + STEP) / frames));
    await new Promise(requestAnimationFrame); // keep the page responsive
  }
  const end = enc.flush();
  if (end.length) chunks.push(new Uint8Array(end));
  const mp3 = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0; for (const c of chunks) { mp3.set(c, o); o += c.length; }
  return mp3.buffer;
}

// ---------- MP3 tags (ID3v2.3) with a generated cover ----------
function concatBytes(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const ascii = (s) => Uint8Array.from(s, c => c.charCodeAt(0) & 0xff);
function utf16(s) { // BOM + UTF-16LE
  const b = new Uint8Array(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2 + i * 2] = c & 0xff; b[3 + i * 2] = c >> 8; }
  return b;
}
function frame(id, data) {
  const h = new Uint8Array(10); h.set(ascii(id));
  new DataView(h.buffer).setUint32(4, data.length);
  return concatBytes([h, data]);
}
const textFrame = (id, s) => frame(id, concatBytes([[1], utf16(s)]));
function makeCover(rec, size = 600) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), css = getComputedStyle(document.documentElement);
  const a1 = css.getPropertyValue("--a1").trim(), a2 = css.getPropertyValue("--a2").trim(), bg = css.getPropertyValue("--bg").trim();
  g.fillStyle = bg; g.fillRect(0, 0, size, size);
  const grad = g.createLinearGradient(0, 0, size, size); grad.addColorStop(0, a1); grad.addColorStop(1, a2);
  g.globalAlpha = 0.9; g.fillStyle = grad; g.fillRect(0, 0, size, size * 0.62); g.globalAlpha = 1;
  const peaks = peaksFromWav(rec.wav, 48);
  if (peaks) {
    g.fillStyle = "rgba(255,255,255,.85)";
    const w = size * 0.84 / peaks.length, x0 = size * 0.08, mid = size * 0.31;
    peaks.forEach((p, i) => { const h = Math.max(4, p * size * 0.4); g.fillRect(x0 + i * w, mid - h / 2, w * 0.55, h); });
  }
  g.fillStyle = css.getPropertyValue("--ink").trim();
  g.font = `700 ${Math.round(size * 0.075)}px "Bricolage Grotesque", system-ui, sans-serif`;
  const words = rec.title.split(" "); let line = "", y = size * 0.75;
  for (const w of words) { // simple wrap, two lines max
    if (g.measureText(line + w).width > size * 0.84 && line) { g.fillText(line.trim(), size * 0.08, y); y += size * 0.09; line = ""; }
    line += w + " ";
  }
  g.fillText(line.trim(), size * 0.08, y);
  g.globalAlpha = 0.6; g.font = `500 ${Math.round(size * 0.035)}px "Geist", system-ui, sans-serif`;
  g.fillText(`Rubato  ·  seed ${rec.seed}`, size * 0.08, size * 0.93); g.globalAlpha = 1;
  const b64 = c.toDataURL("image/jpeg", 0.88).split(",")[1];
  return Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
}
function buildId3(rec) {
  const frames = [
    textFrame("TIT2", rec.title),
    textFrame("TPE1", "Rubato"),
    textFrame("TALB", "Rubato"),
    textFrame("TYER", String(new Date(rec.createdAt).getFullYear())),
    frame("COMM", concatBytes([[1], ascii(lang === "fr" ? "fra" : "eng"), utf16(""), [0, 0], utf16(rec.input.prompt)])),
    frame("TXXX", concatBytes([[1], utf16("seed"), [0, 0], utf16(String(rec.seed))])),
  ];
  if (rec.input.bpm) frames.push(textFrame("TBPM", String(rec.input.bpm)));
  if (rec.input.lyrics && rec.input.lyrics !== "[Instrumental]")
    frames.push(frame("USLT", concatBytes([[1], ascii(rec.input.vocal_language === "fr" ? "fra" : "eng"), utf16(""), [0, 0], utf16(rec.input.lyrics)])));
  try { frames.push(frame("APIC", concatBytes([[0], ascii("image/jpeg"), [0], [3], [0], makeCover(rec)]))); } catch {}
  const body = concatBytes(frames), n = body.length;
  const head = concatBytes([ascii("ID3"), [3, 0, 0], [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]]);
  return concatBytes([head, body]);
}

// ---------- history (IndexedDB) ----------
const db = new Promise((resolve, reject) => {
  const req = indexedDB.open("tapeloop", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("tracks", { keyPath: "id" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function store(mode, fn) {
  const tx = (await db).transaction("tracks", mode);
  const req = fn(tx.objectStore("tracks"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error("Storage error"));
  });
}
const dbPut = (rec) => store("readwrite", s => s.put(rec));
const dbAll = () => store("readonly", s => s.getAll());
// Older versions numbered batches b1, b2… from zero on every page load, so takes made in
// different sessions could share a batch. Split those groups where a "1/N" take starts a new run.
async function splitOldBatches(all) {
  const open = new Map();
  for (const rec of all) {
    if (!rec.batch || !/^b\d+$/.test(rec.batch)) continue;
    const [k, n] = String(rec.variation || "").split("/").map(Number);
    let g = open.get(rec.batch);
    if (!g || k === 1 || k <= g.k || n !== g.n) { g = { id: `${rec.batch}-${rec.createdAt}`, k: 0, n }; open.set(rec.batch, g); }
    g.k = k; rec.batch = g.id;
    try { await dbPut(rec); } catch {}
  }
}
const dbDelete = (id) => store("readwrite", s => s.delete(id));
const dbClear = () => store("readwrite", s => s.clear());

// ---------- waveform ----------
function peaksFromWav(wav, buckets) {
  const v = new DataView(wav);
  if (v.getUint16(20, true) !== 1 || v.getUint16(34, true) !== 16) return null;
  const ch = v.getUint16(22, true);
  const pcm = new Int16Array(wav, 44, (wav.byteLength - 44) >> 1);
  const frames = Math.floor(pcm.length / ch), per = frames / buckets;
  const stride = Math.max(1, Math.floor(per / 256)); // sample sparsely on long tracks
  // RMS loudness per bucket, normalised to the loudest one: shows the song's
  // shape even on heavily compressed audio where peaks are flat.
  const peaks = new Float32Array(buckets);
  let max = 1e-9;
  for (let b = 0; b < buckets; b++) {
    let sum = 0, n = 0;
    for (let f = Math.floor(b * per), end = Math.floor((b + 1) * per); f < end; f += stride)
      for (let c = 0; c < ch; c++) { const x = pcm[f * ch + c] / 32768; sum += x * x; n++; }
    peaks[b] = n ? Math.sqrt(sum / n) : 0;
    if (peaks[b] > max) max = peaks[b];
  }
  for (let b = 0; b < buckets; b++) peaks[b] /= max;
  return peaks;
}

function attachWaveform(canvas, audio, source, onTick) {
  let peaks = Array.isArray(source) ? source : peaksFromWav(source, 1000);
  if (!peaks) { canvas.remove(); return () => {}; }
  const draw = () => {
    const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const css = getComputedStyle(document.documentElement);
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const playedColor = css.getPropertyValue("--a1").trim();
    const rest = css.getPropertyValue("--wave-rest").trim() || css.getPropertyValue("--muted").trim();
    const gap = 4, bw = 2.5, bars = Math.floor(w / gap);
    const played = audio.duration ? audio.currentTime / audio.duration : 0;
    for (let i = 0; i < bars; i++) {
      const lo = Math.floor(i / bars * peaks.length), hi = Math.max(lo + 1, Math.floor((i + 1) / bars * peaks.length));
      let p = 0; for (let k = lo; k < hi; k++) p = Math.max(p, peaks[k]);
      const bh = Math.max(2, p * (h - 6));
      const on = (i + 0.5) / bars <= played;
      g.fillStyle = on ? playedColor : rest;
      g.globalAlpha = 1;
      g.beginPath();
      g.roundRect ? g.roundRect(i * gap, (h - bh) / 2, bw, bh, 1.25) : g.rect(i * gap, (h - bh) / 2, bw, bh);
      g.fill();
    }
    g.globalAlpha = 1;
    if (played > 0 && played < 1) { // playhead
      g.fillStyle = css.getPropertyValue("--ink").trim();
      g.fillRect(Math.round(played * w) - 1, 0, 2, h);
    }
    onTick?.();
  };
  let raf = 0;
  const loop = () => { draw(); raf = audio.paused ? 0 : requestAnimationFrame(loop); };
  audio.addEventListener("play", () => { if (!raf) loop(); });
  for (const ev of ["pause", "seeked", "loadedmetadata", "ended"]) audio.addEventListener(ev, draw);
  new ResizeObserver(draw).observe(canvas);
  const seek = (e) => {
    if (!audio.duration) return;
    const r = canvas.getBoundingClientRect();
    audio.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * audio.duration;
    draw();
  };
  canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); seek(e); });
  canvas.addEventListener("pointermove", (e) => { if (canvas.hasPointerCapture(e.pointerId)) seek(e); });
  canvas.addEventListener("keydown", (e) => {
    if (!audio.duration) return;
    if (e.key === "ArrowRight") audio.currentTime = Math.min(audio.duration, audio.currentTime + 5);
    else if (e.key === "ArrowLeft") audio.currentTime = Math.max(0, audio.currentTime - 5);
    else return;
    e.preventDefault(); draw();
  });
  draw();
  draw.load = (wav) => { peaks = peaksFromWav(wav, 1000); draw(); }; // the audio was edited
  return draw;
}

// ---------- tracks ----------
const STAR = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const PENCIL = `<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
const DOTS = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>`;
const hueOf = (key) => { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
let nowAudio = null; // the track shown on the LCD
const PLAY = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>`;
const PAUSE = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1" fill="currentColor"/><rect x="14" y="4.5" width="4" height="15" rx="1" fill="currentColor"/></svg>`;
const clock = (s) => !isFinite(s) ? "0:00" : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const slug = (rec) => `${rec.title.replace(/\s+/g, "-").toLowerCase()}-${rec.seed}`;
const trackRenderers = new Set(); // re-label tracks on language change

function updateEmpty() {
  const n = $("tracks").children.length;
  $("emptyMsg").hidden = !!n;
  $("clearAll").hidden = !n;
  $("libTools").hidden = !n;
  syncExamples(!n);
  applyFilter();
  updateStorage();
}

async function addTrack(rec, { autoplay = false } = {}) {
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to evict saved tracks
  let saved = true;
  try { await dbPut(rec); } catch (e) { saved = false; console.warn("History save failed:", e); }
  const li = await renderTrack(rec, saved);
  if (autoplay) li.querySelector("audio").play().catch(() => {});
}

// Keep the list newest-first, whatever order tracks are (re)inserted in.
function insertTrack(li) {
  const created = Number(li.dataset.created);
  const before = [...$("tracks").children].find(x => Number(x.dataset.created) < created);
  $("tracks").insertBefore(li, before ?? null);
}

// ---------- A/B compare (variations of one batch) ----------
const batches = new Map(); // batch id -> Set<{rec, li, audio}>
const takeNo = (rec) => parseInt(rec.variation, 10) || 0;

function refreshCompare(batch) {
  if (!batch || !batches.has(batch)) return;
  const all = [...batches.get(batch)];
  const live = all.filter(e => e.li.isConnected).sort((a, b) => takeNo(a.rec) - takeNo(b.rec));
  for (const e of all) {
    const box = e.li.querySelector(".cmp");
    if (live.length < 2 || !e.li.isConnected) { box.hidden = true; box.replaceChildren(); continue; }
    box.hidden = false;
    const lab = document.createElement("span");
    lab.className = "hint"; lab.textContent = t("cmp.label");
    box.replaceChildren(lab, ...live.map(m => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "cmp-btn"; b.textContent = takeNo(m.rec);
      b.setAttribute("aria-pressed", String(m === e));
      b.title = t("cmp.tip", { n: takeNo(m.rec) }); b.setAttribute("aria-label", b.title);
      b.onclick = () => switchTake(e, m);
      return b;
    }));
  }
}

// Jump to another take at the same moment; keep playing if we were.
function switchTake(from, to) {
  if (from === to) return;
  // Trimmed takes don't start at the same point: line them up on the original recording.
  const at = Math.max(0, from.audio.currentTime + (from.rec.edit?.start ?? 0) - (to.rec.edit?.start ?? 0)), wasPlaying = !from.audio.paused;
  from.audio.pause();
  const go = () => {
    to.audio.currentTime = Math.min(at, to.audio.duration || at);
    if (wasPlaying) to.audio.play().catch(() => {});
    to.audio.dispatchEvent(new Event("seeked"));
  };
  if (to.audio.readyState >= 1) go(); else to.audio.addEventListener("loadedmetadata", go, { once: true });
  to.li.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  to.li.querySelector('.cmp-btn[aria-pressed="true"]')?.focus({ preventScroll: true });
}

// ---------- undo delete ----------
let pendingDelete = null;
function offerUndo({ title, commit, undo }) {
  pendingDelete?.commit(); // only one undo at a time
  const toast = $("toast");
  const entry = {
    commit: () => { clearTimeout(entry.timer); if (pendingDelete === entry) { pendingDelete = null; toast.hidden = true; } commit(); },
    undo: () => { clearTimeout(entry.timer); pendingDelete = null; toast.hidden = true; undo(); },
  };
  pendingDelete = entry;
  entry.title = title;
  labelToast();
  toast.hidden = false;
  // restart the countdown animation
  const bar = toast.querySelector(".toast-bar"); bar.style.animation = "none"; void bar.offsetWidth; bar.style.animation = "";
  entry.timer = setTimeout(entry.commit, 8000);
  $("toastUndo").onclick = entry.undo;
}
function labelToast() {
  if (!pendingDelete) return;
  $("toastMsg").textContent = t("toast.deleted", { title: pendingDelete.title });
  $("toastUndo").textContent = t("toast.undo");
}
addEventListener("pagehide", () => pendingDelete?.commit());
addEventListener("keydown", (e) => {
  if (pendingDelete && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) {
    e.preventDefault(); pendingDelete.undo();
  }
});

function reuseSettings(input, seed) {
  fill(input); $("seed").value = seed;
  setDock(true); selectTab("style");
  $("prompt").focus({ preventScroll: true });
  $("form").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
}

async function renderTrack(rec, saved = true) {
  const { input, seed } = rec;
  // What is played and exported: the original, or its edited version. rec.wav always stays the original.
  let wav = rec.edit ? AE.render(rec.wav, rec.edit) : rec.wav;
  let url = await urlFromBytes(wav, "audio/wav"), version = 0;
  let mp3Url = null, mp3State = "idle", mp3Pct = 0;
  const li = document.createElement("li");
  li.className = "track";
  li.innerHTML = `
    <span class="tab" aria-hidden="true"></span>
    <div class="lane-name">
      <button type="button" class="play">${PLAY}</button>
      <div class="t-main">
        <div class="t-titlerow"><h3 class="t-title"></h3>
          <button type="button" class="icon-btn mini" data-act="rename">${PENCIL}</button></div>
        <div class="chips"></div>
        <div class="cmp" hidden></div>
      </div>
    </div>
    <div class="lane-wave">
      <canvas class="wave" tabindex="0"></canvas>
      <div class="t-sub"><span class="t-desc"></span><span class="t-time"><span class="cur">0:00</span> / <span class="dur">0:00</span></span></div>
    </div>
    <div class="acts">
      <button type="button" class="icon-btn star" data-act="fav" aria-pressed="false">${STAR}</button>
      <button type="button" class="btn small" data-act="mp3">MP3</button>
      <button type="button" class="btn small" data-act="wav">WAV</button>
      <details class="more">
        <summary class="icon-btn" data-act="more">${DOTS}</summary>
        <div class="menu">
          <button type="button" data-act="edit"></button>
          <button type="button" data-act="reuse"></button>
          <button type="button" data-act="remove" class="danger"></button>
          <p class="hint when"></p>
        </div>
      </details>
    </div>
    <audio preload="metadata" src="${url}"></audio>`;
  li.style.setProperty("--hue", String(hueOf(rec.batch || rec.id)));
  li.querySelector(".t-title").textContent = rec.title;
  li.querySelector(".t-desc").textContent = input.prompt;
  const audio = li.querySelector("audio"), play = li.querySelector(".play"), wave = li.querySelector(".wave");
  const mp3Btn = li.querySelector('[data-act="mp3"]');

  const label = () => {
    const chips = [];
    if (rec.variation) chips.push([t("track.take", { v: rec.variation }), "take"]);
    if (rec.edit) chips.push([t("track.edited"), "take"]);
    chips.push([t("track.secs", { n: rec.edit ? Math.round(rec.edit.end - rec.edit.start) : input.audio_duration })]);
    if (input.bpm) chips.push([t("track.bpm", { n: input.bpm })]);
    if (input.keyscale) chips.push([input.keyscale]);
    if (input.num_inference_steps && input.num_inference_steps !== 8) chips.push([t("track.steps", { n: input.num_inference_steps })]);
    chips.push([t("track.seed", { s: String(seed) })]);
    li.querySelector(".chips").replaceChildren(...chips.map(([txt, cls]) => {
      const c = document.createElement("span"); c.className = "chip" + (cls ? ` ${cls}` : ""); c.textContent = txt; return c;
    }));
    play.title = t(audio.paused ? "track.play" : "track.pause"); play.setAttribute("aria-label", play.title);
    wave.title = t("track.seek"); wave.setAttribute("aria-label", wave.title);
    const star = li.querySelector('[data-act="fav"]');
    star.setAttribute("aria-pressed", String(!!rec.fav));
    star.title = t(rec.fav ? "track.unfav" : "track.fav"); star.setAttribute("aria-label", star.title);
    const ren = li.querySelector('[data-act="rename"]');
    ren.title = t("track.rename"); ren.setAttribute("aria-label", ren.title);
    li.querySelector(".t-title").textContent = rec.title;
    li.querySelector('[data-act="reuse"]').textContent = t("track.reuse");
    li.querySelector('[data-act="edit"]').textContent = t("track.edit");
    const more = li.querySelector('[data-act="more"]');
    more.title = t("track.more"); more.setAttribute("aria-label", more.title);
    li.querySelector('[data-act="remove"]').textContent = t("track.delete");
    mp3Btn.textContent = mp3State === "busy" ? `MP3 ${mp3Pct}%` : mp3State === "fail" ? t("track.mp3Fail") : "MP3";
    const date = new Date(rec.createdAt).toLocaleString(lang === "fr" ? "fr-FR" : "en-US", { dateStyle: "medium", timeStyle: "short" });
    const when = li.querySelector(".when");
    when.textContent = `${date}, ${t("track.made", { s: Number(rec.secs) })}`;
    if (!saved) { const e = document.createElement("span"); e.className = "error"; e.textContent = ` ${t("track.notSaved")}`; when.append(e); }
  };
  li.dataset.created = rec.createdAt;
  li._rec = rec;
  const entry = { rec, li, audio };
  if (rec.batch) {
    if (!batches.has(rec.batch)) batches.set(rec.batch, new Set());
    batches.get(rec.batch).add(entry);
  }
  label();
  trackRenderers.add(label);

  // custom player
  const sync = () => {
    play.innerHTML = audio.paused ? PLAY : PAUSE;
    li.classList.toggle("playing", !audio.paused);
    document.body.classList.toggle("playing", anyPlaying());
    play.title = t(audio.paused ? "track.play" : "track.pause"); play.setAttribute("aria-label", play.title);
  };
  play.onclick = () => {
    if (audio.paused) {
      for (const a of document.querySelectorAll(".track audio")) if (a !== audio) a.pause();
      audio.play().catch(() => {});
    } else audio.pause();
  };
  audio.addEventListener("play", () => {
    for (const a of document.querySelectorAll(".track audio")) if (a !== audio) a.pause();
    nowAudio = audio;
    sync();
  });
  audio.addEventListener("pause", sync);
  audio.addEventListener("ended", sync);
  audio.addEventListener("loadedmetadata", () => { li.querySelector(".dur").textContent = clock(audio.duration); });
  const cur = li.querySelector(".cur");
  const redraw = attachWaveform(wave, audio, wav, () => {
    cur.textContent = clock(audio.currentTime);
    if (audio === nowAudio) $("lcdTime").textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  });
  redrawers.add(redraw);

  li.querySelector('[data-act="fav"]').onclick = async () => {
    rec.fav = !rec.fav; label(); applyFilter(); updateStorage();
    try { await dbPut(rec); } catch { rec.fav = !rec.fav; label(); applyFilter(); }
  };
  li.querySelector('[data-act="rename"]').onclick = () => {
    const h = li.querySelector(".t-title");
    const input = document.createElement("input");
    input.type = "text"; input.className = "rename"; input.value = rec.title; input.maxLength = 80;
    h.replaceWith(input); input.focus(); input.select();
    let done = false;
    const finish = async (save) => {
      if (done) return; done = true;
      const v = input.value.trim();
      input.replaceWith(h);
      if (save && v && v !== rec.title) {
        const old = rec.title; rec.title = v; label(); applyFilter();
        try { await dbPut(rec); } catch { rec.title = old; label(); }
      }
      li.querySelector('[data-act="rename"]').focus();
    };
    input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") finish(false); };
    input.onblur = () => finish(true);
  };
  li.querySelector('[data-act="wav"]').onclick = () => download(url, `${slug(rec)}.wav`);
  li.querySelector('[data-act="edit"]').onclick = () => {
    li.querySelector(".more").open = false;
    openEditor(rec, async (edit) => {
      const old = rec.edit; rec.edit = edit;
      try { await dbPut(rec); } catch (e) { rec.edit = old; throw e; }
      wav = edit ? AE.render(rec.wav, edit) : rec.wav;
      for (const u of [url, mp3Url]) if (u?.startsWith("blob:")) URL.revokeObjectURL(u);
      mp3Url = null; mp3State = "idle"; version++;
      url = await urlFromBytes(wav, "audio/wav");
      audio.src = url;
      redraw.load?.(wav); label();
    });
  };
  mp3Btn.onclick = async () => {
    if (!mp3Url) {
      const v = version;
      mp3Btn.disabled = true; mp3State = "busy";
      try {
        const audioMp3 = await wavToMp3(wav, (r) => { mp3Pct = Math.round(r * 100); label(); });
        const mp3 = concatBytes([buildId3({ ...rec, wav }), new Uint8Array(audioMp3)]).buffer;
        const made = await urlFromBytes(mp3, "audio/mpeg");
        if (v === version) mp3Url = made; // else the track was edited meanwhile: this file is outdated
        mp3State = "idle";
      } catch (e) {
        lame = undefined; mp3State = "fail"; mp3Btn.title = e.message;
      }
      mp3Btn.disabled = false; label();
      if (!mp3Url) return;
    }
    download(mp3Url, `${slug(rec)}.mp3`);
  };
  li.querySelector('[data-act="reuse"]').onclick = () => {
    li.querySelector(".more").open = false;
    reuseSettings(input, seed);
  };
  li.querySelector('[data-act="remove"]').onclick = () => {
    li.querySelector(".more").open = false;
    audio.pause();
    li.remove();
    trackRenderers.delete(label); redrawers.delete(redraw);
    updateEmpty(); refreshCompare(rec.batch);
    offerUndo({
      title: rec.title,
      commit: async () => {
        await dbDelete(rec.id).catch(() => {});
        for (const u of [url, mp3Url]) if (u?.startsWith("blob:")) URL.revokeObjectURL(u);
        batches.get(rec.batch)?.delete(entry);
      },
      undo: () => {
        insertTrack(li);
        trackRenderers.add(label); redrawers.add(redraw);
        label(); updateEmpty(); refreshCompare(rec.batch); redraw();
      },
    });
  };
  insertTrack(li);
  updateEmpty();
  refreshCompare(rec.batch);
  return li;
}

$("clearAll").onclick = async () => {
  if (!confirm(t("tracks.confirm"))) return;
  for (const a of document.querySelectorAll(".track audio")) a.pause();
  pendingDelete?.commit();
  await dbClear().catch(() => {});
  trackRenderers.clear(); redrawers.clear(); batches.clear();
  for (const ex of examples) redrawers.add(ex.redraw);
  $("tracks").replaceChildren(); updateEmpty();
};

async function restoreHistory() {
  try {
    const all = (await dbAll()).sort((a, b) => a.createdAt - b.createdAt);
    await splitOldBatches(all);
    for (const rec of all) {
      try { await renderTrack(rec); } // one bad record must not hide the others
      catch (e) { console.warn("Could not show a track:", rec?.id, e); }
    }
  } catch (e) { console.warn("Could not read history:", e); }
  updateEmpty();
}

// ---------- sound editor ----------
const editor = (() => {
  const dlg = $("editor"), cv = $("edWave");
  let rec, save, peaks, info, e, was, ctx, src, playFrom = 0, t0 = 0, raf = 0, gainInfo, busy = false;
  const secs = (x) => `${num(x, 1)} s`;
  const pos = () => src ? Math.min(e.end - e.start, playFrom + ctx.currentTime - t0) : playFrom; // in the edited track

  function draw() {
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (!w) return;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const css = getComputedStyle(document.documentElement), col = (n) => css.getPropertyValue(n).trim();
    const g = cv.getContext("2d"), X = (s) => s / info.seconds * w;
    g.scale(dpr, dpr);
    g.fillStyle = col("--field"); g.fillRect(X(e.start), 0, X(e.end - e.start), h);
    const gap = 4, bars = Math.floor(w / gap);
    for (let i = 0; i < bars; i++) {
      const lo = Math.floor(i / bars * peaks.length), hi = Math.max(lo + 1, Math.floor((i + 1) / bars * peaks.length));
      let p = 0; for (let k = lo; k < hi; k++) p = Math.max(p, peaks[k]);
      const s = (i + 0.5) / bars * info.seconds, on = s >= e.start && s <= e.end;
      const bh = Math.max(2, p * (h - 14) * (on ? AE.fadeAt(e, s - e.start) : 1));
      g.fillStyle = on ? col("--a1") : col("--wave-rest");
      g.fillRect(i * gap, (h - bh) / 2, 2.5, bh);
    }
    g.fillStyle = col("--ink");
    for (const [x, d] of [[X(e.start), 1], [X(e.end), -1]]) { // handles
      g.fillRect(d > 0 ? x : x - 3, 0, 3, h);
      g.fillRect(d > 0 ? x : x - 10, h / 2 - 14, 10, 28);
    }
    if (src || playFrom) { g.fillStyle = col("--a2"); g.fillRect(X(e.start + pos()) - 1, 0, 2, h); }
    $("edTime").textContent = `${clock(pos())} / ${clock(e.end - e.start)}`;
  }
  function label() {
    $("edTitle").textContent = t("edit.title", { title: rec.title });
    for (const [id, v] of [["edStartOut", e.start], ["edEndOut", e.end], ["edInOut", e.fadeIn], ["edOutOut", e.fadeOut]]) $(id).textContent = secs(v);
    $("edLevelInfo").textContent = !e.level ? "" : (() => {
      const db = 20 * Math.log10(gainInfo.gain), sign = db > 0.05 ? "+" : db < -0.05 ? "−" : "";
      return t(gainInfo.capped ? "edit.levelCapped" : "edit.levelInfo", { db: sign + num(Math.abs(db), 1) });
    })();
    $("edPlay").innerHTML = src ? PAUSE : PLAY;
    $("edPlay").title = t(src ? "track.pause" : "track.play"); $("edPlay").setAttribute("aria-label", $("edPlay").title);
    $("edReset").disabled = AE.isNoop(e, info.seconds);
  }
  function set(patch) {
    e = AE.clean({ ...e, ...patch }, info.seconds);
    gainInfo = AE.levelGain(info, e);
    $("edStart").value = e.start; $("edEnd").value = e.end; $("edIn").value = e.fadeIn; $("edOut").value = e.fadeOut; $("edLevel").checked = e.level;
    playFrom = Math.min(playFrom, e.end - e.start);
    paintRanges(); label(); draw();
  }
  function change(patch) { // stop first: the preview must always match the settings
    if (src) { const at = e.start + pos(); stop(); playFrom = Math.max(0, at - (patch.start ?? e.start)); }
    $("edNote").textContent = t("edit.note"); $("edNote").classList.remove("error");
    set(patch);
  }
  function stop(at = pos()) {
    cancelAnimationFrame(raf); playFrom = at;
    if (src) { src.onended = null; try { src.stop(); } catch {} src = null; }
  }
  function play() {
    if (playFrom >= e.end - e.start - 0.05) playFrom = 0;
    const out = AE.render(rec.wav, e, info), v = new DataView(out), ch = v.getUint16(22, true), pcm = new Int16Array(out, 44);
    ctx ??= new AudioContext(); ctx.resume();
    const buf = ctx.createBuffer(ch, pcm.length / ch, v.getUint32(24, true));
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = pcm[i * ch + c] / 32768; }
    src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
    src.onended = () => { stop(0); label(); draw(); };
    t0 = ctx.currentTime; src.start(0, playFrom);
    const loop = () => { draw(); raf = requestAnimationFrame(loop); }; loop(); label();
  }

  $("edPlay").onclick = () => { if (src) { stop(); label(); draw(); } else play(); };
  $("edStart").oninput = () => change({ start: Math.min(+$("edStart").value, e.end - AE.MIN_LENGTH) });
  $("edEnd").oninput = () => change({ end: +$("edEnd").value });
  $("edIn").oninput = () => change({ fadeIn: +$("edIn").value });
  $("edOut").oninput = () => change({ fadeOut: Math.min(+$("edOut").value, e.end - e.start), fadeIn: Math.min(e.fadeIn, Math.max(0, e.end - e.start - $("edOut").value)) });
  $("edLevel").onchange = () => change({ level: $("edLevel").checked });
  $("edTrim").onclick = () => change(AE.findSound(info));
  $("edReset").onclick = () => change({ start: 0, end: info.seconds, fadeIn: 0, fadeOut: 0, level: false });

  let drag = null; // "start" | "end" | "seek"
  const at = (ev) => { const r = cv.getBoundingClientRect(); return Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)) * info.seconds; };
  const move = (ev) => {
    const s = at(ev);
    if (drag === "start") change({ start: Math.min(s, e.end - AE.MIN_LENGTH) });
    else if (drag === "end") change({ end: s });
    else { stop(Math.min(e.end - e.start, Math.max(0, s - e.start))); label(); draw(); }
  };
  cv.onpointerdown = (ev) => {
    const near = info.seconds * 16 / cv.clientWidth, s = at(ev), a = Math.abs(s - e.start), z = Math.abs(s - e.end);
    drag = s <= e.start || (a < near && a <= z) ? "start" : s >= e.end || z < near ? "end" : "seek";
    was = !!src; cv.setPointerCapture(ev.pointerId); move(ev);
  };
  cv.onpointermove = (ev) => { if (drag) move(ev); };
  cv.onpointerup = cv.onpointercancel = () => { if (drag === "seek" && was) play(); drag = null; };

  $("edCancel").onclick = () => dlg.close();
  $("edSave").onclick = async () => {
    if (busy) return;
    busy = true; stop(); label(); $("edSave").disabled = true;
    try { await save(AE.isNoop(e, info.seconds) ? null : e); dlg.close(); }
    catch (err) {
      console.warn("Saving the edit failed:", err);
      $("edNote").textContent = t("track.notSaved"); $("edNote").classList.add("error");
    }
    busy = false; $("edSave").disabled = false;
  };
  dlg.addEventListener("close", () => { stop(0); peaks = info = null; }); // frees the analysis; also runs on Escape
  new ResizeObserver(() => { if (dlg.open && info) draw(); }).observe(cv);

  return (r, onSave) => {
    for (const a of document.querySelectorAll(".track audio")) a.pause();
    rec = r; save = onSave; playFrom = 0;
    peaks = peaksFromWav(rec.wav, 1000); info = AE.analyse(rec.wav);
    $("edStart").max = $("edEnd").max = info.seconds;
    $("edNote").textContent = t("edit.note"); $("edNote").classList.remove("error");
    e = AE.clean(rec.edit, info.seconds);
    dlg.showModal(); set({});
  };
})();
const openEditor = (rec, save) => editor(rec, save);

// ---------- examples (open while there are no tracks, folded below them otherwise) ----------
const examples = [];
let examplesOpen = null;
function syncExamples(noTracks) {
  if (examplesOpen === noTracks) return;
  examplesOpen = noTracks;
  $("examples").open = noTracks;
}
$("examples").addEventListener("toggle", () => { if (!$("examples").open) for (const ex of examples) ex.audio.pause(); });

function renderExample(ex) {
  const li = document.createElement("li");
  li.className = "track example";
  li.innerHTML = `
    <span class="tab" aria-hidden="true"></span>
    <div class="lane-name">
      <button type="button" class="play">${PLAY}</button>
      <div class="t-main"><h3 class="t-title"></h3><div class="chips"></div></div>
    </div>
    <div class="lane-wave">
      <canvas class="wave" tabindex="0"></canvas>
      <div class="t-sub"><span class="t-desc"></span><span class="t-time"><span class="cur">0:00</span> / <span class="dur"></span></span></div>
    </div>
    <div class="acts"><button type="button" class="btn small" data-act="reuse"></button></div>
    <audio preload="metadata"></audio>`;
  const audio = li.querySelector("audio"), play = li.querySelector(".play"), wave = li.querySelector(".wave");
  audio.src = `examples/${ex.file}`;
  li.style.setProperty("--hue", String(hueOf(ex.id)));
  li.querySelector(".t-desc").textContent = ex.input.prompt;
  li.querySelector(".dur").textContent = clock(ex.input.audio_duration);
  const label = () => {
    li.querySelector(".t-title").textContent = t(`preset.${ex.id}`);
    const chips = [t("track.secs", { n: ex.input.audio_duration }), t("track.bpm", { n: ex.input.bpm }), ex.input.keyscale];
    li.querySelector(".chips").replaceChildren(...chips.map(txt => { const c = document.createElement("span"); c.className = "chip"; c.textContent = txt; return c; }));
    li.querySelector('[data-act="reuse"]').textContent = t("ex.reuse");
    wave.title = t("track.seek"); wave.setAttribute("aria-label", wave.title);
    sync();
  };
  const sync = () => {
    play.innerHTML = audio.paused ? PLAY : PAUSE;
    li.classList.toggle("playing", !audio.paused);
    document.body.classList.toggle("playing", anyPlaying());
    play.title = t(audio.paused ? "track.play" : "track.pause"); play.setAttribute("aria-label", play.title);
  };
  play.onclick = () => audio.paused ? audio.play().catch(() => {}) : audio.pause();
  audio.addEventListener("play", () => {
    for (const a of document.querySelectorAll(".track audio")) if (a !== audio) a.pause();
    nowAudio = audio; sync();
  });
  audio.addEventListener("pause", sync);
  audio.addEventListener("ended", sync);
  li.querySelector('[data-act="reuse"]').onclick = () => reuseSettings(ex.input, ex.seed);
  $("exampleList").append(li);
  const cur = li.querySelector(".cur");
  const redraw = attachWaveform(wave, audio, ex.peaks, () => {
    cur.textContent = clock(audio.currentTime);
    if (audio === nowAudio) $("lcdTime").textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  });
  redrawers.add(redraw); onLangChange(label); label();
  examples.push({ audio, redraw });
}
async function loadExamples() {
  try {
    const list = await (await fetch("examples/examples.json")).json();
    if (!list.length) return;
    $("examples").hidden = false;
    list.forEach(renderExample);
  } catch (e) { console.warn("Examples unavailable:", e); }
}

// ---------- backup ----------
function backupBusy(on) { for (const id of ["backupSave", "backupLoad", "emptyLoad"]) $(id).disabled = on; syncUpdate(); }
const backupError = (e) => () => t({ "bad-file": "backup.badFile", newer: "backup.newer", "too-big": "backup.tooBig" }[e.message] ?? "backup.failed");

$("backupSave").onclick = async () => {
  const recs = [...$("tracks").children].map(li => li._rec);
  if (!recs.length) return show("backupStatus", () => t("backup.nothing"));
  backupBusy(true);
  try {
    const parts = await makeBackup(recs, { lang, theme: document.documentElement.dataset.theme, steps: $("steps").value },
      (i, n) => show("backupStatus", () => t("backup.saving", { i, n })));
    const size = parts.reduce((n, p) => n + p.length, 0), type = "application/zip", d = new Date();
    let url;
    try {
      // When browser storage is full a Blob can be created but not read back: check before promising a file.
      const blob = new Blob(parts, { type });
      await blob.slice(0, 64).arrayBuffer(); await blob.slice(-64).arrayBuffer();
      url = URL.createObjectURL(blob);
    } catch (e) {
      if (size > 300e6) throw e; // too long for a data: URL
      url = dataUrl(concatBytes(parts), type);
    }
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    download(url, `rubato-${day}.zip`);
    if (url.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(url), 120000);
    const n = recs.length;
    show("backupStatus", () => t(n === 1 ? "backup.saved1" : "backup.saved", { n, size: fmtBytes(size) }));
  } catch (e) { console.warn("Backup failed:", e); show("backupStatus", backupError(e), "error"); }
  backupBusy(false);
};

$("backupLoad").onclick = $("emptyLoad").onclick = () => $("backupFile").click();
$("backupFile").onchange = async () => {
  const file = $("backupFile").files[0];
  $("backupFile").value = "";
  if (!file) return;
  if ($("settingsPanel").hidden) $("settingsBtn").click(); // progress and result are shown there
  backupBusy(true);
  let added = 0, skipped = 0, failed = 0, full = false;
  try {
    pendingDelete?.commit();
    const b = await readBackup(file);
    const have = new Set([...$("tracks").children].map(li => li._rec.id));
    let i = 0;
    for await (const r of b.tracks(id => have.has(id))) {
      i++;
      const at = i;
      show("backupStatus", () => t("backup.loading", { i: at, n: b.count }));
      if (r.skipped) { skipped++; continue; }
      if (r.failed) { failed++; continue; }
      try { await dbPut(r.rec); } catch { full = true; break; }
      have.add(r.rec.id);
      try { await renderTrack(r.rec); added++; }
      catch (e) { console.warn("Could not show a restored track:", e); failed++; await dbDelete(r.rec.id).catch(() => {}); }
    }
    if (THEMES.some(x => x.id === b.settings.theme)) setTheme(b.settings.theme);
    if (["4", "6", "8"].includes(b.settings.steps)) { $("steps").value = b.settings.steps; $("steps").dispatchEvent(new Event("change")); }
    if (["fr", "en"].includes(b.settings.lang)) setLang(b.settings.lang);
    navigator.storage?.persist?.().catch(() => {});
    show("backupStatus", () => [t("backup.added", { n: added }), skipped && t("backup.skipped", { n: skipped }),
      failed && t("backup.unreadable", { n: failed }), full && t("backup.full")].filter(Boolean).join(" "), failed || full ? "error" : undefined);
  } catch (e) { console.warn("Restore failed:", e); show("backupStatus", backupError(e), "error"); }
  backupBusy(false);
};

// ---------- empty state & footer ----------
(function emptyWave() {
  const g = $("emptyWave");
  let html = "";
  for (let i = 0; i < 60; i++) {
    const h = 6 + Math.abs(Math.sin(i * 0.45) * Math.cos(i * 0.13)) * 34;
    html += `<rect x="${i * 4}" y="${(48 - h) / 2}" width="2.5" height="${h}" rx="1.2"/>`;
  }
  g.innerHTML = html;
})();

function renderFooter() {
  const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const slots = {
    model: link("https://huggingface.co/ACE-Music/acestep-v15-xl-turbo-diffusers", "ACE-Step v1.5 XL turbo"),
    space: link("https://huggingface.co/spaces/webml-community/songpress-studio", "Songpress Studio"),
    licenses: `<a href="vendor/LICENSE-Diffusers-js.txt">${t("footer.licenses")}</a>`,
    lame: link("https://www.npmjs.com/package/@breezystack/lamejs", "lamejs"),
  };
  $("footer").innerHTML = STRINGS_SAFE(t("footer.model")).replace(/\{(\w+)\}/g, (_, k) => slots[k] ?? "");
}
// t() fills {placeholders} it knows; leave link slots intact by escaping first.
function STRINGS_SAFE(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// ---------- search & favourites filter ----------
let favOnly = false;
function applyFilter() {
  const q = $("search").value.trim().toLowerCase();
  let visible = 0;
  const lis = [...$("tracks").children];
  for (const li of lis) {
    const r = li._rec;
    const hay = `${r.title} ${r.input.prompt} ${r.input.lyrics ?? ""}`.toLowerCase();
    const ok = (!favOnly || r.fav) && (!q || hay.includes(q));
    li.hidden = !ok; if (ok) visible++;
  }
  $("noMatch").hidden = !(lis.length && !visible);
}
$("search").addEventListener("input", applyFilter);
$("favFilter").onclick = () => { favOnly = !favOnly; $("favFilter").setAttribute("aria-pressed", String(favOnly)); applyFilter(); };

// ---------- storage gauge ----------
function fmtBytes(b) {
  if (b >= 1e9) return `${num(b / 1e9, 1)} ${t("unit.gb")}`;
  if (b >= 1e6) return `${num(b / 1e6, 1)} ${t("unit.mb")}`;
  return `${num(Math.max(1, Math.round(b / 1e3)))} ${t("unit.kb")}`;
}
let storageSeq = 0;
async function updateStorage() {
  const recs = [...$("tracks").children].map(li => li._rec);
  $("storage").hidden = !recs.length;
  if (!recs.length) { $("storageText").textContent = ""; return; }
  const size = recs.reduce((n, r) => n + (r.wav?.byteLength ?? 0), 0);
  const loose = recs.filter(r => !r.fav);
  $("tidy").disabled = !loose.length;
  const seq = ++storageSeq;
  let line = t(recs.length === 1 ? "storage.line1" : "storage.line", { n: recs.length, size: fmtBytes(size) });
  let ratio = null;
  try {
    const { usage, quota } = await navigator.storage.estimate();
    if (seq !== storageSeq) return;
    // The estimate lags behind recent writes; only show it once it makes sense.
    if (quota && usage >= size) { line += " " + t("storage.browser", { used: fmtBytes(usage), quota: fmtBytes(quota) }); ratio = usage / quota; }
  } catch {}
  $("storageText").textContent = line;
  $("storageMeter").style.width = ratio == null ? "0" : `${Math.min(100, ratio * 100).toFixed(1)}%`;
  $("storage").classList.toggle("full", ratio != null && ratio > 0.9);
}
$("tidy").onclick = async () => {
  const lis = [...$("tracks").children].filter(li => !li._rec.fav);
  if (!lis.length) return;
  const size = lis.reduce((n, li) => n + (li._rec.wav?.byteLength ?? 0), 0);
  if (!confirm(t(lis.length === 1 ? "storage.confirm1" : "storage.confirm", { n: lis.length, size: fmtBytes(size) }))) return;
  pendingDelete?.commit();
  for (const li of lis) {
    li.querySelector("audio").pause();
    await dbDelete(li._rec.id).catch(() => {});
    li.remove();
  }
  for (const b of batches.keys()) refreshCompare(b);
  updateEmpty();
};

// ---------- lyrics helper ----------
const SECTIONS = ["Intro", "Verse", "Pre-Chorus", "Chorus", "Bridge", "Outro", "Instrumental"];
for (const tag of SECTIONS) {
  const b = document.createElement("button");
  b.type = "button"; b.className = "tag"; b.textContent = `[${tag}]`; b.dataset.tag = tag;
  b.onclick = () => insertSection(tag);
  $("lyrTools").append(b);
}
function insertSection(tag) {
  const ta = $("lyrics");
  let v = ta.value;
  if (v.trim() === "[Instrumental]" && tag !== "Instrumental") v = "";
  const start = ta.value === v ? ta.selectionStart : v.length, end = ta.value === v ? ta.selectionEnd : v.length;
  const before = v.slice(0, start), after = v.slice(end);
  const pre = !before ? "" : before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const ins = `${pre}[${tag}]\n`;
  ta.value = before + ins + after;
  const pos = (before + ins).length;
  ta.focus(); ta.setSelectionRange(pos, pos);
  ta.dispatchEvent(new Event("input"));
}
function lyricsWords() {
  const txt = $("lyrics").value.replace(/\[[^\]]*\]/g, " ");
  const cjk = (txt.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
  const latin = txt.replace(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g, " ").split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
  return latin + Math.round(cjk / 2); // ~2 CJK characters per sung "word"
}
function updateLyricsCount() {
  const w = lyricsWords(), d = Number($("duration").value);
  if (!w) return show("lyrCount", null);
  if (w > d * 2) {
    const need = Math.min(240, Math.ceil(w / 1.5 / 5) * 5);
    show("lyrCount", () => t("lyr.tooLong", { w, d, need }), "warn");
  } else show("lyrCount", () => t("lyr.count", { w, d }));
}
$("lyrics").addEventListener("input", updateLyricsCount);
$("duration").addEventListener("input", updateLyricsCount);

// ---------- dock (composer at the bottom) ----------
const TABS = ["style", "lyrics", "adv"];
function selectTab(id) {
  for (const k of TABS) {
    const on = k === id;
    $(`tab-${k}`).setAttribute("aria-selected", String(on));
    $(`tab-${k}`).tabIndex = on ? 0 : -1;
    $(`pane-${k}`).hidden = !on;
  }
}
for (const k of TABS) {
  $(`tab-${k}`).onclick = () => selectTab(k);
  $(`tab-${k}`).onkeydown = (e) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const next = TABS[(TABS.indexOf(k) + d + TABS.length) % TABS.length];
    selectTab(next); $(`tab-${next}`).focus();
  };
}
selectTab("style");

function setDock(open) {
  $("dockBody").hidden = !open;
  $("dockMin").setAttribute("aria-expanded", String(open));
  $("form").classList.toggle("min", !open);
  try { localStorage.setItem("tapeloop.dock", open ? "1" : "0"); } catch {}
}
$("dockMin").onclick = () => setDock($("dockBody").hidden);
try { if (localStorage.getItem("tapeloop.dock") === "0") setDock(false); } catch {}

$("queueBtn").onclick = () => {
  const open = $("queueBox").hidden;
  $("queueBox").hidden = !open;
  $("queueBtn").setAttribute("aria-expanded", String(open));
};

// Cmd/Ctrl+Enter generates from anywhere in the composer.
$("form").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !$("genBtn").disabled) { e.preventDefault(); $("form").requestSubmit(); }
});

// Keep the page scrollable above the fixed dock.
new ResizeObserver(() => {
  document.documentElement.style.setProperty("--dock-h", `${$("form").offsetHeight}px`);
}).observe($("form"));

// Only one "more" menu open; close it when clicking elsewhere.
document.addEventListener("toggle", (e) => {
  if (e.target.matches?.("details.more") && e.target.open)
    for (const d of document.querySelectorAll("details.more[open]")) if (d !== e.target) d.open = false;
}, true);
document.addEventListener("pointerdown", (e) => {
  for (const d of document.querySelectorAll("details.more[open]")) if (!d.contains(e.target)) d.open = false;
});
$("offload").addEventListener("change", () => { $("lcdVram").hidden = !$("offload").checked; compatAck = false; checkCompat(); });

// ---------- boot ----------
function relabel() {
  markLang();
  setState(state);
  for (const id in status) show(id, status[id].fn, status[id].kind);
  syncOutputs();
  renderQueue();
  for (const fn of trackRenderers) fn();
  for (const b of batches.keys()) refreshCompare(b);
  renderTags();
  labelToast();
  for (const b of $("lyrTools").children) { b.title = t("lyr.insert", { tag: `[${b.dataset.tag}]` }); }
  updateStorage();
  updateLyricsCount();
  renderFooter();
  checkCompat();
  syncUpdate(); syncInstall();
}
onLangChange(relabel);

applyI18n();
setTheme(document.documentElement.dataset.theme || "nocturne");
show("modelStatus", () => t("model.idle"));
show("genDetail", () => t("gen.needModel"));
relabel();
restoreHistory();
loadExamples();
initPwa({
  // Never while something would be lost: a load, a generation, waiting jobs, a backup or restore.
  canUpdate: () => (state === "idle" || state === "ready") && !current && !queue.length && !$("backupSave").disabled,
  modelLoaded: () => state === "ready",
});
checkWebGPU().then((msg) => {
  if (!msg) return checkCompat();
  show("modelStatus", msg, "error");
  $("loadBtn").dataset.blocked = "1";
  $("loadBtn").disabled = true;
});
