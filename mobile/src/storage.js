// Données gardées sur le téléphone (AsyncStorage) : réglages, historique, fiches
// complétées par photo, fiches produits pour le hors connexion.
// Tout est chargé en mémoire au démarrage ; les écritures partent en arrière-plan.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import { SCHOOLS, TOPICS, DEFAULT_PREFS, PROFILE_ALLERGENS, DIETS } from "./core";
import { LANGS } from "./i18n";
import { analyzeHealth, HEALTH_VERSION } from "../../public/lib/health.js";

const K = { settings: "bayyin:settings", history: "bayyin:history", local: "bayyin:local", pack: "bayyin:pack" };
const MAX_RECENT = 60;

let settings = null;
let history = [];
let local = {};
let pack = {};
const listeners = new Set();
const emit = (what) => listeners.forEach((fn) => fn(what));
const save = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});

function deviceLang() {
  try {
    for (const l of getLocales()) {
      const code = l.languageCode === "in" ? "id" : l.languageCode; // ancien code de l'indonésien sur Android
      if (LANGS.includes(code)) return code;
    }
  } catch {
    /* pas d'information de langue */
  }
  return "fr";
}

export async function initStorage() {
  const pairs = await AsyncStorage.multiGet([K.settings, K.history, K.local, K.pack]).catch(() => []);
  const get = (k) => {
    const row = pairs.find((p) => p[0] === k);
    try {
      return row && row[1] ? JSON.parse(row[1]) : null;
    } catch {
      return null;
    }
  };
  const s = get(K.settings) || {};
  const school = SCHOOLS[s.school] || s.school === "custom" ? s.school : DEFAULT_PREFS.school;
  settings = {
    lang: LANGS.includes(s.lang) ? s.lang : deviceLang(),
    school,
    topics: { ...SCHOOLS.standard, ...(SCHOOLS[school] || {}), ...(s.topics || {}) },
    packAt: s.packAt || null,
    packCount: s.packCount || 0,
    profile: {
      allergens: ((s.profile && s.profile.allergens) || []).filter((a) => PROFILE_ALLERGENS.includes(a)),
      diet: s.profile && DIETS.includes(s.profile.diet) ? s.profile.diet : null,
    },
    onboarded: !!s.onboarded,
    toured: !!s.toured,
    notif: s.notif !== false, // alertes de rappel (si le téléphone les autorise)
    scanSound: s.scanSound === true, // son à la lecture d'un code (coupé par défaut)
    halal: s.halal !== false, // faux = mode santé seul (pour qui ne cherche pas le halal) : aucun verdict halal affiché
    recipeAlerts: s.recipeAlerts !== false, // alerte quand la recette d'un produit suivi change
    notifAsked: !!s.notifAsked,
    scans: s.scans || 0, // nombre de fiches ouvertes (demande d'avis)
    reviewAsked: s.reviewAsked || 0,
    reviewAsks: s.reviewAsks || 0, // nombre de demandes d'avis déjà faites
    reviewAskedAt: s.reviewAskedAt || 0,
    reviewRated: s.reviewRated || 0, // a donné son avis lui-même
    toolUse: s.toolUse && typeof s.toolUse === "object" ? s.toolUse : {}, // outils les plus utilisés (raccourcis de l'accueil)
    toolsSeen: !!s.toolsSeen, // pastille « Nouveau » de Tous les outils
    promo: s.promo && typeof s.promo === "object" ? s.promo : null, // découverte de Premium : { n, at }
    theme: ["auto", "light", "dark"].includes(s.theme) ? s.theme : "auto",
    schoolPreview: s.schoolPreview === true, // aperçu privé des avis des 4 écoles, avant leur relecture (voir SchoolViews)
    textSize: ["s", "m", "l", "xl"].includes(s.textSize) ? s.textSize : "m", // taille du texte choisie dans Apparence
    distrust: Array.isArray(s.distrust) ? s.distrust : [],
    // Profils de la famille (Premium) : prénom, allergies et régime de chacun
    members: (Array.isArray(s.members) ? s.members : []).slice(0, 8).filter((m) => m && m.id && m.name).map((m) => ({
      id: String(m.id).slice(0, 20), name: String(m.name).slice(0, 24),
      allergens: (m.allergens || []).filter((a) => PROFILE_ALLERGENS.includes(a)), diet: DIETS.includes(m.diet) ? m.diet : null,
    })),
    ram: s.ram && typeof s.ram === "object" ? s.ram : null, // mode Ramadan : position arrondie, angle de l'aube
  };
  history = Array.isArray(get(K.history)) ? get(K.history) : [];
  // Note santé calculée avec une ancienne méthode : recalculée depuis la fiche gardée
  let stale = false;
  history = history.map((e) => {
    const p = e && e.p;
    if (!p || !p.raw || (p.kind || p.raw.kind || "food") !== "food" || !p.health || p.health.v === HEALTH_VERSION) return e;
    stale = true;
    try { return { ...e, p: { ...p, health: analyzeHealth(p.raw) } }; } catch { return e; }
  });
  if (stale) save(K.history, history);
  local = get(K.local) || {};
  pack = get(K.pack) || {};
  // Pack en plusieurs morceaux (Android limite la taille d'une valeur stockée) : chargé en arrière-plan
  loadPackChunks();
}
const CHUNK = 150;
async function loadPackChunks() {
  try {
    const n = Number(await AsyncStorage.getItem(K.pack + ":n")) || 0;
    if (!n) return;
    const rows = await AsyncStorage.multiGet(Array.from({ length: n }, (_, i) => `${K.pack}:${i}`));
    const all = {};
    for (const [, v] of rows) { try { Object.assign(all, JSON.parse(v) || {}); } catch { /* morceau abîmé */ } }
    pack = { ...pack, ...all };
  } catch { /* stockage indisponible */ }
}

export const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

// ---------- réglages ----------
export const getSettings = () => settings;
// Vérification halal active ? (désactivée = mode santé : Nutri-Score, additifs, allergènes, rappels)
export const halalOn = () => !settings || settings.halal !== false;
export function setSettings(patch) {
  settings = { ...settings, ...patch };
  save(K.settings, settings);
  emit("settings");
}
// Profils de la famille
export function addMember(name) {
  name = String(name || "").trim().slice(0, 24);
  if (!name || settings.members.length >= 8) return null;
  const m = { id: "m" + Date.now().toString(36), name, allergens: [], diet: null };
  setSettings({ members: [...settings.members, m] });
  return m.id;
}
export const removeMember = (id) => setSettings({ members: settings.members.filter((m) => m.id !== id) });
const updateMember = (id, fn) => setSettings({ members: settings.members.map((m) => (m.id === id ? { ...m, ...fn(m) } : m)) });
export function toggleMemberAllergen(id, tag) {
  if (!PROFILE_ALLERGENS.includes(tag)) return;
  updateMember(id, (m) => ({ allergens: m.allergens.includes(tag) ? m.allergens.filter((a) => a !== tag) : [...m.allergens, tag] }));
}
export const setMemberDiet = (id, diet) => updateMember(id, () => ({ diet: DIETS.includes(diet) ? diet : null }));
// Organismes de certification que l'utilisateur ne suit pas
export function toggleDistrust(id) {
  const d = settings.distrust || [];
  setSettings({ distrust: d.includes(id) ? d.filter((x) => x !== id) : [...d, id] });
}
// Réglages d'origine (la langue et le thème sont gardés)
export function resetSettings() {
  setSettings({ school: DEFAULT_PREFS.school, topics: { ...SCHOOLS.standard }, profile: { allergens: [], diet: null }, distrust: [] });
}
export function setSchool(school) {
  if (SCHOOLS[school]) setSettings({ school, topics: { ...SCHOOLS[school] } });
}
export function setTopic(topic, decision) {
  const topics = { ...settings.topics, [topic]: decision };
  const match = Object.keys(SCHOOLS).find((s) => TOPICS.every((tp) => SCHOOLS[s][tp] === topics[tp]));
  setSettings({ topics, school: match || "custom" });
}

export function toggleAllergen(tag) {
  const list = settings.profile.allergens;
  const allergens = list.includes(tag) ? list.filter((a) => a !== tag) : [...list, tag];
  setSettings({ profile: { ...settings.profile, allergens } });
}
export function setDiet(diet) {
  setSettings({ profile: { ...settings.profile, diet: DIETS.includes(diet) ? diet : null } });
}

// ---------- historique ----------
export const getHistory = () => history;
export const getEntry = (code) => history.find((e) => e.code === code) || null;
export function addToHistory(p) {
  const prev = getEntry(p.code);
  const entry = { code: p.code, at: Date.now(), fav: prev ? prev.fav : false, p };
  const rest = history.filter((e) => e.code !== p.code);
  const favs = rest.filter((e) => e.fav);
  const recent = rest.filter((e) => !e.fav).slice(0, MAX_RECENT - 1);
  history = [entry, ...favs, ...recent].sort((a, b) => b.at - a.at);
  save(K.history, history);
  emit("history");
}
export function toggleFav(code) {
  history = history.map((e) => (e.code === code ? { ...e, fav: !e.fav } : e));
  save(K.history, history);
  emit("history");
  const e = getEntry(code);
  return !!(e && e.fav);
}
/** Remplace la fiche d'un produit de l'historique sans changer sa place (recette mise à jour) */
export function updateEntry(code, p) {
  if (!getEntry(code)) return;
  history = history.map((e) => (e.code === code ? { ...e, p } : e));
  save(K.history, history);
  emit("history");
}
/** Retire un seul produit de l'historique (glisser la ligne) */
export function removeFromHistory(code) {
  history = history.filter((e) => e.code !== code);
  save(K.history, history);
  emit("history");
}
export function clearHistory() {
  history = history.filter((e) => e.fav);
  save(K.history, history);
  emit("history");
}

// ---------- fiches complétées par photo ----------
export const getLocal = (code) => local[code] || null;
export const localCount = () => Object.keys(local).length;
export function setLocal(code, raw) {
  local = { ...local, [code]: raw };
  save(K.local, local);
}

// ---------- fiches pour le hors connexion ----------
// Les fiches consultées sont gardées une à une ; le « pack » des produits populaires en un bloc.
export async function getCachedRaw(code) {
  if (pack[code]) return pack[code];
  try {
    const s = await AsyncStorage.getItem("bayyin:p:" + code);
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
}
export function cacheRaw(code, raw) {
  AsyncStorage.setItem("bayyin:p:" + code, JSON.stringify(raw)).catch(() => {});
}
export function setPack(products) {
  pack = products;
  const codes = Object.keys(products);
  const pairs = [];
  for (let i = 0; i * CHUNK < codes.length; i++) {
    const part = {};
    codes.slice(i * CHUNK, (i + 1) * CHUNK).forEach((c) => { part[c] = products[c]; });
    pairs.push([`${K.pack}:${i}`, JSON.stringify(part)]);
  }
  AsyncStorage.removeItem(K.pack).catch(() => {}); // ancien format (une seule valeur)
  AsyncStorage.multiSet([...pairs, [K.pack + ":n", String(pairs.length)]]).catch(() => {});
}
