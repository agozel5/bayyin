// Journal technique intégré (caché dans les Réglages : 5 touchers sur la ligne de version).
// Sert à comprendre un blocage sur un téléphone qu'on ne peut pas brancher : erreurs, temps où l'app
// est restée occupée, touchers reçus et écrans ouverts. Rien ne quitte le téléphone : l'utilisateur
// copie le journal lui-même s'il veut l'envoyer. Aucun contenu personnel (ni produit, ni position).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import Constants from "expo-constants";

// Activé seulement si app.json › extra.diag vaut true (à remettre le temps d'un diagnostic, puis envoyer
// une mise à jour) : sinon rien n'est enregistré et le journal n'est pas accessible.
export const DIAG_ON = !!(Constants.expoConfig && Constants.expoConfig.extra && Constants.expoConfig.extra.diag);

const KEY = "bayyin:diag";
const MAX = 400;
let lines = [];
let saveT = null;
const t0 = Date.now();

function stamp() {
  const d = new Date();
  const p = (n, k = 2) => String(n).padStart(k, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

export function dlog(kind, msg) {
  if (!DIAG_ON) return;
  try {
    lines.push(`${stamp()} ${kind} ${String(msg).slice(0, 400)}`);
    if (lines.length > MAX) lines = lines.slice(-MAX);
    if (!saveT) saveT = setTimeout(() => { saveT = null; AsyncStorage.setItem(KEY, JSON.stringify(lines)).catch(() => {}); }, 1500);
  } catch { /* le journal ne doit jamais gêner l'app */ }
}

export function diagText() {
  return [`Bayyin ${Platform.OS} ${Platform.Version} · lancé depuis ${Math.round((Date.now() - t0) / 1000)} s`, ...lines].join("\n");
}

export function diagClear() {
  lines = [];
  AsyncStorage.removeItem(KEY).catch(() => {});
}

let lastTouch = 0;
export function diagTouch(e) {
  if (!DIAG_ON) return false;
  const now = Date.now();
  if (now - lastTouch < 120) return false;
  lastTouch = now;
  const n = e && e.nativeEvent;
  if (n) dlog("toucher", `${Math.round(n.pageX)},${Math.round(n.pageY)}`);
  return false; // n'intercepte jamais le toucher
}

let installed = false;
export function installDiag() {
  if (installed) return;
  installed = true;
  if (!DIAG_ON) { AsyncStorage.removeItem(KEY).catch(() => {}); return; } // ancien journal effacé
  // journal de la session précédente (utile si l'app a été fermée de force pendant un blocage)
  AsyncStorage.getItem(KEY).then((raw) => {
    try {
      const prev = JSON.parse(raw || "[]");
      if (Array.isArray(prev) && prev.length) lines = [...prev.slice(-150), "—— nouveau lancement ——", ...lines].slice(-MAX);
    } catch { /* ignoré */ }
  }).catch(() => {});
  dlog("start", `${Platform.OS} ${Platform.Version}`);
  for (const lvl of ["error", "warn"]) {
    const orig = console[lvl];
    console[lvl] = (...a) => {
      try { dlog(lvl, a.map((x) => (x && x.stack) || (typeof x === "object" ? JSON.stringify(x) : String(x))).join(" ")); } catch { /* ignoré */ }
      orig && orig.apply(console, a);
    };
  }
  try {
    const EU = global.ErrorUtils;
    if (EU && EU.getGlobalHandler) {
      const prev = EU.getGlobalHandler();
      EU.setGlobalHandler((err, fatal) => { dlog(fatal ? "FATAL" : "erreur", (err && (err.stack || err.message)) || err); prev && prev(err, fatal); });
    }
  } catch { /* ignoré */ }
  // l'app est-elle restée occupée ? (minuterie de 250 ms qui arrive en retard)
  let last = Date.now();
  setInterval(() => {
    const now = Date.now(), late = now - last - 250;
    if (late > 400) dlog("occupé", `${late} ms`);
    last = now;
  }, 250);
}
