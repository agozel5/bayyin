// Commerces halal autour de soi, d'après OpenStreetMap (carte collaborative, licence ODbL).
// Les commerces sont repérés par l'étiquette diet:halal=only (100 % halal) ou diet:halal=yes
// (propose du halal), et par cuisine=halal sur les restaurants.
// Données : pré-téléchargées chaque semaine (data/places/, pays couverts), sinon API Overpass en direct ;
// recherche de ville : Nominatim.
// La position est arrondie à environ 100 m avant d'être envoyée.

export const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
export const NOMINATIM = "https://nominatim.openstreetmap.org/search";
export const RADII = [1000, 3000, 10000];
export const CATEGORIES = ["butcher", "restaurant", "grocery", "bakery", "other"];
export const HEALTH_CATEGORIES = ["organic", "restaurant", "grocery", "market"];

// Position envoyée à Overpass arrondie à 2 décimales (≈ 1 km) : « position approximative » au sens d'Apple.
// Le rayon est élargi d'autant ; livePlaces retire ensuite ce qui dépasse le rayon demandé.
const round = (x) => Math.round(x * 100) / 100;
const PAD = 800;

export function buildQuery(lat, lon, radius) {
  const a = `(around:${Math.round(radius) + PAD},${round(lat)},${round(lon)})`;
  return `[out:json][timeout:25];(nwr${a}["diet:halal"~"^(yes|only)$"];nwr${a}["cuisine"~"halal",i];);out tags center qt 200;`;
}

// Mode santé (sans verdict halal) : commerces bio, restaurants végétariens ou vegan, primeurs, marchés.
export function buildHealthQuery(lat, lon, radius) {
  const a = `(around:${Math.round(radius) + PAD},${round(lat)},${round(lon)})`;
  const food = '["amenity"~"^(restaurant|cafe|fast_food)$"]';
  return `[out:json][timeout:25];(nwr${a}["shop"~"^(organic|health_food|greengrocer|farm)$"];nwr${a}["shop"]["organic"~"^(only|yes)$"];` +
    `nwr${a}${food}["diet:vegan"~"^(only|yes)$"];nwr${a}${food}["diet:vegetarian"="only"];nwr${a}["amenity"="marketplace"];);out tags center qt 200;`;
}
/** Étiquette santé d'un commerce : vegan, vegetarian, organic, fresh (fruits et légumes), market */
export function healthTagOf(t) {
  if (t.amenity === "marketplace") return "market";
  if (/^(restaurant|cafe|fast_food)$/.test(t.amenity || "")) return /^(only|yes)$/.test(t["diet:vegan"] || "") ? "vegan" : "vegetarian";
  if (/^(greengrocer|farm)$/.test(t.shop || "")) return "fresh";
  return "organic";
}
export function healthCategoryOf(t) {
  const tag = healthTagOf(t);
  return tag === "vegan" || tag === "vegetarian" ? "restaurant" : tag === "fresh" ? "grocery" : tag;
}

export function categoryOf(tags) {
  const shop = tags.shop || "";
  const amenity = tags.amenity || "";
  if (shop === "butcher") return "butcher";
  if (["restaurant", "fast_food", "cafe", "food_court", "ice_cream", "bar"].includes(amenity)) return "restaurant";
  if (["bakery", "pastry", "confectionery"].includes(shop)) return "bakery";
  if (["supermarket", "convenience", "greengrocer", "deli", "grocery", "general", "frozen_food", "health_food", "variety_store", "kiosk", "seafood", "spices", "wholesale"].includes(shop)) return "grocery";
  return "other";
}

// Distance en mètres (formule de haversine)
export function distance(lat1, lon1, lat2, lon2) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function addressOf(t) {
  const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
  return [street, t["addr:city"] || t["addr:place"]].filter(Boolean).join(", ");
}

// Certification indiquée par les contributeurs (plusieurs écritures existent dans OpenStreetMap)
function certificationOf(t) {
  for (const [k, v] of Object.entries(t)) if (/halal/.test(k) && /cert/.test(k) && v) return String(v);
  return null;
}

/** Réponse Overpass -> liste de commerces triés par distance */
export function parsePlaces(json, lat, lon, mode = "halal") {
  const seen = new Set();
  const out = [];
  for (const el of (json && json.elements) || []) {
    const t = el.tags || {};
    const plat = el.lat ?? (el.center && el.center.lat);
    const plon = el.lon ?? (el.center && el.center.lon);
    if (plat == null || plon == null) continue;
    const name = t.name || t.brand || "";
    const key = `${el.type}/${el.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const halal = t["diet:halal"] === "only" ? "only" : "yes";
    out.push({
      id: key,
      name,
      lat: plat,
      lon: plon,
      cat: mode === "health" ? healthCategoryOf(t) : categoryOf(t),
      halal,
      ...(mode === "health" ? { tag: healthTagOf(t) } : {}),
      cert: certificationOf(t),
      address: addressOf(t),
      hours: t.opening_hours || "",
      phone: t.phone || t["contact:phone"] || "",
      website: t.website || t["contact:website"] || "",
      distance: distance(lat, lon, plat, plon),
    });
  }
  return out.sort((a, b) => a.distance - b.distance);
}

// ---------------------------------------------------------------------------
// 1) Données pré-téléchargées (data/places/, mises à jour chaque semaine) : instantané
// ---------------------------------------------------------------------------
const ABS = "https://bayyinapp.com/data/places/";
export const PLACES_BASE =
  typeof location !== "undefined" && /^https?:/.test(location.protocol) ? new URL("data/places/", location.href).href : ABS;
// AbortSignal.timeout n'existe pas partout (moteur de l'app mobile) : délai seulement s'il est disponible
const timeoutOpt = (ms) => (typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
// Promise.any : le premier serveur qui répond (repli maison si le moteur ne l'a pas)
const firstOk = (jobs) => (Promise.any ? Promise.any(jobs) : new Promise((ok, ko) => {
  let left = jobs.length;
  jobs.forEach((j) => j.then(ok, () => { if (--left === 0) ko(new Error("all failed")); }));
}));
const cache = new Map();
function getJson(url, timeout = 8000) {
  if (!cache.has(url)) {
    const job = fetch(url, timeoutOpt(timeout))
      .then((r) => (r.ok ? r.json() : r.status === 404 ? null : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch((e) => { cache.delete(url); throw e; });
    cache.set(url, job);
  }
  return cache.get(url);
}
/** Le point est-il dans un pays dont les commerces sont pré-téléchargés ? */
export function coveredBy(index, lat, lon) {
  if (!index || !index.countries) return false;
  return Object.values(index.countries).some(({ bbox }) => bbox && lat >= bbox[0] && lat <= bbox[2] && lon >= bbox[1] && lon <= bbox[3]);
}
/** Carreaux de 1° qui touchent le cercle de recherche */
export function tilesAround(lat, lon, radius) {
  const dLat = radius / 111000, dLon = radius / (111000 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  const out = [];
  for (let a = Math.floor(lat - dLat); a <= Math.floor(lat + dLat); a++)
    for (let o = Math.floor(lon - dLon); o <= Math.floor(lon + dLon); o++) out.push(`${a}_${o}`);
  return out;
}
export async function localPlaces(lat, lon, radius, base = PLACES_BASE) {
  const index = await getJson(`${base}index.json`);
  if (!coveredBy(index, lat, lon)) return null;
  const have = new Set(index.tiles || []);
  const tiles = await Promise.all(tilesAround(lat, lon, radius).filter((k) => have.has(k)).map((k) => getJson(`${base}${k}.json`)));
  const list = tiles.flat().filter(Boolean)
    .map((p) => ({ address: "", hours: "", phone: "", website: "", cert: null, ...p, distance: distance(lat, lon, p.lat, p.lon) }))
    .filter((p) => p.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
  return { list, source: "local", updated: index.updated };
}

// ---------------------------------------------------------------------------
// 2) En direct (Overpass), hors des pays couverts : les serveurs sont interrogés en même temps,
//    le premier qui répond l'emporte (au lieu d'attendre 30 s qu'un serveur lent abandonne).
// ---------------------------------------------------------------------------
const live = new Map();
export async function livePlaces(lat, lon, radius, mode = "halal") {
  const q = mode === "health" ? buildHealthQuery(lat, lon, radius) : buildQuery(lat, lon, radius);
  const ck = `${q}|${lat.toFixed(4)},${lon.toFixed(4)}`; // le tri dépend de la position exacte
  if (live.has(ck)) return live.get(ck);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 25000);
  try {
    const json = await firstOk(OVERPASS.map(async (url) => {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q), signal: ctl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }));
    const out = { list: parsePlaces(json, lat, lon, mode).filter((p) => p.distance <= radius), source: "live" };
    live.set(ck, out);
    return out;
  } catch {
    throw new Error("overpass");
  } finally {
    clearTimeout(timer);
    ctl.abort(); // arrête les requêtes encore en cours
  }
}

/** Commerces halal dans un rayon donné (en mètres) : données locales si possible, sinon en direct */
export async function fetchPlaces(lat, lon, radius = 3000, mode = "halal") {
  if (mode === "health") return livePlaces(lat, lon, radius, mode); // pas de données pré-téléchargées pour ce mode
  try {
    const local = await localPlaces(lat, lon, radius);
    if (local) return local;
  } catch { /* données locales indisponibles : en direct */ }
  return livePlaces(lat, lon, radius);
}

/** Ville ou adresse -> coordonnées (premier résultat) */
export async function geocode(text, lang = "fr") {
  const url = `${NOMINATIM}?format=jsonv2&limit=1&accept-language=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, timeoutOpt(15000));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  if (!list.length) return null;
  return { lat: Number(list[0].lat), lon: Number(list[0].lon), label: list[0].display_name };
}

// Itinéraire : Plans sur iPhone, Google Maps ailleurs
export function directionsUrl(p, ios) {
  return ios
    ? `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.name || "")}`
    : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;
}
export const osmUrl = (p) => `https://www.openstreetmap.org/${p.id}`;

// ---------------------------------------------------------------------------
// Horaires OpenStreetMap (« Mo-Sa 09:00-20:00; Su off », « 24/7 »…) : ouvert maintenant ?
// Seules les écritures courantes sont lues ; sinon null (on affiche alors les horaires bruts).
// ---------------------------------------------------------------------------
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
function daySet(spec) {
  const out = new Set();
  for (const part of spec.split(",")) {
    const m = part.trim().match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!m) return null;
    let a = DAYS.indexOf(m[1]); const b = m[2] ? DAYS.indexOf(m[2]) : a;
    for (let i = 0; i < 7; i++) { out.add(a); if (a === b) break; a = (a + 1) % 7; }
  }
  return out;
}
export function parseHours(s) {
  const txt = String(s || "").trim();
  if (!txt) return null;
  if (txt === "24/7") return Array.from({ length: 7 }, () => [[0, 1440]]);
  const week = Array.from({ length: 7 }, () => null);
  for (const raw of txt.split(";")) {
    const rule = raw.trim();
    if (!rule) continue;
    const m = rule.match(/^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?,?)+)?\s*(.*)$/);
    const days = m[1] ? daySet(m[1].replace(/,$/, "")) : new Set([0, 1, 2, 3, 4, 5, 6]);
    if (!days) return null;
    const body = m[2].trim();
    let spans = [];
    if (/^(off|closed)$/i.test(body)) spans = [];
    else {
      for (const r of body.split(",")) {
        const t = r.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
        if (!t) return null;
        const a = +t[1] * 60 + +t[2]; let b = +t[3] * 60 + +t[4];
        if (b <= a) b += 1440; // ferme après minuit
        spans.push([a, b]);
      }
    }
    for (const d of days) week[d] = spans;
  }
  return week.map((x) => x || []);
}
/** { open: true, until: "02:00" } | { open: false, opens: "09:00" | null } | null si illisible */
export function openState(s, now = new Date()) {
  const week = parseHours(s);
  if (!week) return null;
  const d = (now.getDay() + 6) % 7, min = now.getHours() * 60 + now.getMinutes();
  const hhmm = (x) => `${String(Math.floor((x % 1440) / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
  for (const [a, b] of week[(d + 6) % 7]) if (b > 1440 && min < b - 1440) return { open: true, until: b - 1440 >= 1440 ? null : hhmm(b) };
  for (const [a, b] of week[d]) if (min >= a && min < b) return { open: true, until: b - a >= 1440 ? null : hhmm(b) };
  const later = week[d].filter(([a]) => a > min).sort((x, y) => x[0] - y[0])[0];
  return { open: false, opens: later ? hhmm(later[0]) : null };
}
