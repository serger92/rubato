// Installing Rubato as an app, and updates that replace every file at once (see sw.js).
import { t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const DRAFT = "tapeloop.draft";
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const desktopSafari = /^((?!chrom|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent) && /Mac/.test(navigator.platform) && !navigator.maxTouchPoints;

let canUpdate = () => true, modelLoaded = () => false;
let waiting = null, dismissed = false, asked = false, prompt = null;

// ---------- update message ----------
export function syncUpdate() { // called whenever the engine's state or the language changes
  const show = !!waiting && !dismissed && canUpdate();
  $("update").hidden = !show;
  if (show) $("updateMsg").textContent = t(modelLoaded() ? "update.readyModel" : "update.ready");
}
function offer(sw) { waiting = sw; dismissed = false; syncUpdate(); }

function watch(reg) {
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
  reg.addEventListener("updatefound", () => {
    const sw = reg.installing;
    sw?.addEventListener("statechange", () => {
      // Without a controller this is the first visit: nothing to update.
      if (sw.state === "installed" && navigator.serviceWorker.controller) offer(sw);
    });
  });
}

// What is typed in the composer survives the reload.
const fields = () => [...$("form").elements].filter(el => el.id && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName));
function keepDraft() {
  try { sessionStorage.setItem(DRAFT, JSON.stringify(Object.fromEntries(fields().map(el => [el.id, el.value])))); } catch {}
}
function restoreDraft() {
  let d; try { d = JSON.parse(sessionStorage.getItem(DRAFT)); sessionStorage.removeItem(DRAFT); } catch {}
  if (!d) return;
  for (const el of fields()) if (typeof d[el.id] === "string") { el.value = d[el.id]; el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }
}

// ---------- install ----------
export function syncInstall() {
  const how = standalone() ? null : prompt ? "button" : desktopSafari ? "safari" : null;
  $("installRow").hidden = !how;
  $("installBtn").hidden = how !== "button";
  if (how) $("installHint").textContent = t(how === "safari" ? "install.safari" : "install.hint");
}

export function initPwa(opts) {
  ({ canUpdate, modelLoaded } = opts);
  restoreDraft();
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; syncInstall(); });
  addEventListener("appinstalled", () => { prompt = null; syncInstall(); });
  $("installBtn").onclick = async () => { const p = prompt; prompt = null; await p?.prompt(); syncInstall(); };
  $("updateLater").onclick = () => { dismissed = true; syncUpdate(); };
  $("updateNow").onclick = () => {
    if (!canUpdate()) return syncUpdate();
    asked = true; keepDraft();
    if (waiting?.state === "installed") waiting.postMessage("activate"); else location.reload(); // another window already switched
  };
  syncInstall();

  // On a local server, files change all the time: keep nothing, unless ?sw is in the address.
  if (!navigator.serviceWorker || (LOCAL && !new URLSearchParams(location.search).has("sw"))) return;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (asked) location.reload(); });
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    watch(reg);
    let last = Date.now();
    const check = () => { if (document.hidden || Date.now() - last < 15 * 60e3) return; last = Date.now(); reg.update().catch(() => {}); };
    setInterval(check, 60e3); document.addEventListener("visibilitychange", check); // an installed app can stay open for days
  }).catch((e) => console.warn("Offline copy unavailable:", e));
}
