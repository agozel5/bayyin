// Accès à Open Food Facts depuis le navigateur.
// L'API d'Open Food Facts autorise les appels cross-origin (CORS), ce qui permet
// à l'app de fonctionner sans serveur : un simple hébergement statique suffit.
//
// Requêtes GET simples, sans en-tête personnalisé, pour éviter tout pré-vol CORS.

import { classify, ingredientsText, DEFAULT_PREFS } from "./rules.js";
import { analyzeHealth } from "./health.js";
import { analyzeCosmetic } from "./cosmetic.js";
import { classifyBeauty } from "./beauty.js";
import { classifyMedicine, medNoticeUrl, medSource, medShardUrl, medFromShard, MED_SOURCES, MED_DATA_BASE, withProductData } from "./medicine.js";
import { countryFilter, countryTag, popularFile } from "./country.js";
import { FIXTURES } from "./fixtures.js";
import { rankByRelevance, translateQuery, relevance, normalize as normalizeText } from "./search.js";

export const OFF_BASE = "https://world.openfoodfacts.org";
export const FIELDS = [
  "code", "product_name", "product_name_fr", "product_name_en", "product_name_ar", "product_name_tr",
  "brands", "quantity",
  "ingredients_text", "ingredients_text_fr", "ingredients_text_en", "lang", "ingredients_tags",
  "ingredients_text_de", "ingredients_text_es", "ingredients_text_it", "ingredients_text_nl", "ingredients_text_pt", "ingredients_text_tr", "ingredients_text_ar", "ingredients_text_pl",
  "additives_tags", "ingredients_analysis_tags", "labels", "labels_tags",
  "image_front_small_url", "image_front_url", "image_ingredients_url", "image_nutrition_url",
  "nutriscore_grade", "nutriscore_score", "nutriments", "nova_group", "allergens_tags", "traces_tags", "categories_tags",
  "compared_to_category", "states_tags", "emb_codes", "emb_codes_tags", "brands_tags", "origins_tags",
].join(",");

export const productUrl = (code) => `${OFF_BASE}/api/v2/product/${code}.json?fields=${FIELDS}`;
export const OBF_BASE = "https://world.openbeautyfacts.org";
export const beautyUrl = (code) => `${OBF_BASE}/api/v2/product/${code}.json?fields=${FIELDS}`;

// La fiche donne-t-elle une liste d'ingrédients ? (sinon, la base des médicaments peut la compléter)
export const hasList = (p) => Object.keys(p || {}).some((k) => /^ingredients_text/.test(k) && p[k]) || !!(p && (p.ingredients_tags || []).length);

// Champs nécessaires pour recalculer le verdict quand l'utilisateur change de réglage.
const RAW_KEYS = ["code", "product_name", "product_name_fr", "ingredients_text", "ingredients_text_fr", "ingredients_text_en", "lang", "ingredients_tags",
  "ingredients_text_de", "ingredients_text_es", "ingredients_text_it", "ingredients_text_nl", "ingredients_text_pt", "ingredients_text_tr", "ingredients_text_ar", "ingredients_text_pl",
  "additives_tags", "ingredients_analysis_tags", "labels", "labels_fr", "labels_tags", "categories_tags",
  "allergens_tags", "traces_tags", "nutriscore_grade", "nutriscore_score", "nutriments", "nova_group", "kind", "brands", "med_form", "med_cis", "med_src", "med_comp", "med_route", "states_tags", "emb_codes", "emb_codes_tags", "brands_tags", "origins_tags",
  "quantity", "image_front_small_url", "image_front_url", "image_ingredients_url", "image_nutrition_url", "local", "ocr_from", "th"];

// Type de produit : alimentaire (Open Food Facts), cosmétique (Open Beauty Facts) ou médicament (base publique).
// Le verdict halal suit des règles différentes pour chacun.
export function classifyAny(p, prefs = DEFAULT_PREFS) {
  if (p && p.kind === "beauty") return classifyBeauty(p, prefs);
  if (p && p.kind === "medicine") return classifyMedicine(p, prefs);
  return classify(p, prefs);
}

// Mise en forme commune (navigateur et serveur)
// Green-Score (méthode d'Open Food Facts, à partir de l'analyse de cycle de vie Agribalyse de l'ADEME)
// -> forme compacte : note, lettre, score de production, bio, huile de palme, origines, emballage.
export function greenScore(p) {
  const data = p.environmental_score_data || p.ecoscore_data || {};
  const grade = String(p.environmental_score_grade || p.ecoscore_grade || data.grade || "").toLowerCase();
  const score = p.environmental_score_score ?? p.ecoscore_score ?? data.score;
  const known = /^(a-plus|a|b|c|d|e|f)$/.test(grade);
  const adj = data.adjustments || {};
  const agri = data.agribalyse || {};
  const tags = p.ingredients_analysis_tags || [];
  const palm = tags.includes("en:palm-oil-free") ? "free" : tags.includes("en:palm-oil") ? "yes" : tags.includes("en:may-contain-palm-oil") ? "maybe"
    : adj.threatened_species && adj.threatened_species.ingredient ? "yes" : null;
  const labels = p.labels_tags || [];
  const organic = labels.some((t) => /^(en:organic|en:eu-organic|fr:ab-agriculture-biologique|en:ab-agriculture-biologique)$/.test(t));
  const origins = ((adj.origins_of_ingredients && adj.origins_of_ingredients.aggregated_origins) || [])
    .filter((o) => o.origin && o.origin !== "en:unknown").map((o) => ({ origin: o.origin.replace(/^\w+:/, ""), percent: Math.round(o.percent) }));
  // Origine par ingrédient, quand l'étiquette la donne (« blé (France) ») : Open Food Facts la range
  // dans ingredients[].origins ; sinon, l'origine générale du produit (origins_tags)
  const byIngredient = [];
  const walk = (list) => (list || []).forEach((x) => {
    if (x && x.origins) byIngredient.push({ name: String(x.text || "").replace(/_/g, "").trim(), origins: String(x.origins).split(",").map((o) => o.trim().replace(/^\w+:/, "")).filter(Boolean) });
    if (x && x.ingredients) walk(x.ingredients);
  });
  walk(p.ingredients);
  const productOrigins = (p.origins_tags || []).map((o) => String(o).replace(/^\w+:/, "")).filter((o) => o && o !== "unknown");
  const pk = adj.packaging || {};
  const packaging = (pk.packagings || []).map((x) => ({
    material: String(x.material || "").replace(/^\w+:/, ""), shape: String(x.shape || "").replace(/^\w+:/, ""), recyclable: !/non-recyclable/.test(String(x.recycling || "")),
  })).filter((x) => x.material || x.shape);
  return {
    known,
    grade: known ? grade : null,
    score: typeof score === "number" ? Math.round(score) : null,
    production: typeof agri.score === "number" ? Math.round(agri.score) : null,
    co2: typeof agri.co2_total === "number" ? agri.co2_total : null,
    reference: agri.name_fr || agri.name_en || null,
    organic,
    palm,
    origins,
    byIngredient: byIngredient.filter((x) => x.name && x.origins.length).slice(0, 12),
    productOrigins,
    originText: String(p.origin_fr || p.origin || "").trim(),
    packaging,
    packagingScore: typeof pk.value === "number" ? pk.value : null,
    nonRecyclable: !!pk.non_recyclable_and_non_biodegradable_materials,
  };
}

export function present(p, prefs = DEFAULT_PREFS) {
  const raw = {};
  for (const k of RAW_KEYS) if (p[k] !== undefined) raw[k] = p[k];
  const kind = p.kind || "food";
  if (kind === "medicine") {
    return {
      code: p.code, kind, name: p.product_name || "", names: { any: p.product_name }, brand: p.brands || "",
      quantity: normQuantity(p.quantity), image: p.image_front_small_url || p.image_front_url || null,
      // photos et excipients venus de la fiche Open Food Facts du même code (voir withProductData)
      photos: [["front", p.image_front_url || p.image_front_small_url], ["ingredients", p.image_ingredients_url]].filter(([, u]) => u).map(([k, u]) => ({ k, u })),
      ingredients: p.ingredients_text_fr || p.ingredients_text || "", categories: [], form: p.med_form || "", cis: p.med_cis || "",
      medSrc: p.med_src || "FR", medSource: (MED_SOURCES[p.med_src || "FR"] || {}).name || "", composition: p.med_comp || "",
      offUrl: p.med_cis ? (MED_SOURCES[p.med_src] ? MED_SOURCES[p.med_src].notice : medNoticeUrl)(p.med_cis) : "", verdict: classifyMedicine(p, prefs), health: null, raw, local: false,
    };
  }
  return {
    kind,
    code: p.code,
    name: p.product_name_fr || p.product_name || p.product_name_en || "",
    names: { fr: p.product_name_fr, en: p.product_name_en, ar: p.product_name_ar, tr: p.product_name_tr, any: p.product_name },
    brand: (p.brands || "").split(",")[0].trim(),
    quantity: normQuantity(p.quantity),
    image: p.image_front_small_url || p.image_front_url || null,
    // Photos en grand (visionneuse) : face avant, ingrédients, valeurs nutritionnelles
    photos: [["front", p.image_front_url || p.image_front_small_url], ["ingredients", p.image_ingredients_url], ["nutrition", p.image_nutrition_url]]
      .filter(([, u]) => u).map(([k, u]) => ({ k, u })),
    ingredients: ingredientsText(p),
    categories: p.categories_tags || [],
    compared: p.compared_to_category || null, // catégorie de référence d'Open Food Facts (la plus précise)
    offUrl: p.med_cis && MED_SOURCES[p.med_src] ? MED_SOURCES[p.med_src].notice(p.med_cis) : kind === "beauty" ? `https://world.openbeautyfacts.org/product/${p.code}` : `https://world.openfoodfacts.org/product/${p.code}`,
    verdict: classifyAny(p, prefs),
    health: kind === "beauty" ? analyzeCosmetic(p) : analyzeHealth(p),
    raw,
    local: !!p.local, // ingrédients saisis ou photographiés par l'utilisateur
  };
}

// Recalcule le verdict d'un produit déjà présenté avec d'autres réglages.
export function reclassify(p, prefs) {
  return p && p.raw ? { ...p, verdict: classifyAny(p.raw, prefs) } : p;
}

const isHalal = (p) => p.verdict.status === "halal_certifie" || p.verdict.status === "halal_probable";

// ---------------------------------------------------------------------------
// Produits semblables
// Les catégories d'Open Food Facts vont de la plus générale à la plus précise
// (« Snacks › Biscuits › Biscuits au chocolat »). Une alternative doit être du même type :
// on cherche d'abord dans la catégorie la plus précise, puis dans la catégorie juste au-dessus,
// en gardant seulement les produits qui partagent l'essentiel des catégories.
// ---------------------------------------------------------------------------
const GENERIC_CATS = /^[a-z]{2}:(foods?|plant-based-foods(-and-beverages)?|beverages(-and-beverages-preparations)?|snacks|groceries|dairies|meats?(-and-their-products)?|fermented-foods|fermented-milk-products|frozen-foods|non-food-products|open-beauty-facts|cosmetics?|hygiene|body|face|hair|beauty)$/;

export function categoryPath(product) {
  const all = (product.categories || product.categories_tags || []).filter(Boolean);
  const en = all.filter((c) => c.startsWith("en:"));
  const cats = en.length ? en : all;
  // La catégorie de référence d'Open Food Facts est la plus précise ; à défaut, la dernière de la liste.
  const ref = product.compared && cats.includes(product.compared) ? product.compared : cats[cats.length - 1] || null;
  const specific = cats.filter((c) => !GENERIC_CATS.test(c));
  const idx = ref ? specific.indexOf(ref) : -1;
  // Catégorie parente : seulement si elle reste précise (pas « Snacks » ou « Hygiène »)
  const parent = idx > 0 ? specific[idx - 1] : specific.length > 1 && specific[specific.length - 1] === ref ? specific[specific.length - 2] : null;
  return { cats, ref, parent: parent && parent !== ref ? parent : null };
}

const NAME_STOP = new Set(["avec", "sans", "pour", "the", "and", "with", "from", "aux", "des", "les", "une", "100", "bio", "organic"]);
const nameWords = (p) => {
  const brand = new Set(String(p.brand || "").toLowerCase().split(/[^\p{L}\p{N}]+/u));
  return new Set(String(p.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 4 && !NAME_STOP.has(w) && !brand.has(w)));
};

/** Ressemblance entre deux produits (0 à 1) : catégories en commun, et un mot du nom en commun. */
export function similarity(a, b) {
  const A = new Set(categoryPath(a).cats.filter((c) => !GENERIC_CATS.test(c)));
  const B = new Set(categoryPath(b).cats.filter((c) => !GENERIC_CATS.test(c)));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const c of A) if (B.has(c)) inter++;
  const jaccard = inter / (A.size + B.size - inter);
  const wa = nameWords(a), wb = nameWords(b);
  const word = [...wa].some((w) => wb.has(w));
  return Math.min(1, jaccard + (word ? 0.2 : 0));
}

// Choisit les meilleures alternatives : du même type, halal, mieux (ou aussi bien) notées.
// minSim : ressemblance minimale exigée (plus élevée quand on élargit à la catégorie parente).
export function pickAlternatives(product, candidates, limit = 6, { minSim = 0, need = null } = {}) {
  const base = product.health?.score?.score ?? -1;
  const seen = new Set([product.code]);
  const names = new Set([(product.name + product.brand).toLowerCase()]);
  return candidates
    .filter((c) => {
      if (seen.has(c.code)) return false;
      seen.add(c.code);
      const key = (c.name + c.brand).toLowerCase();
      if (names.has(key)) return false;
      names.add(key);
      if ((c.kind || "food") !== (product.kind || "food")) return false; // un aliment pour un aliment
      if (need && !(c.categories || []).includes(need)) return false;
      c.similarity = similarity(product, c);
      if (c.similarity < minSim) return false;
      const s = c.health?.score?.score;
      return isHalal(c) && s !== undefined && s !== null && s >= Math.max(base, 0) && (s > base || !isHalal(product));
    })
    // Produit d'origine non halal : les alternatives certifiées passent d'abord ; sinon la meilleure note
    .sort((a, b) =>
      (!isHalal(product) ? (b.verdict.status === "halal_certifie") - (a.verdict.status === "halal_certifie") : 0) ||
      b.health.score.score - a.health.score.score ||
      b.similarity - a.similarity ||
      (b.verdict.status === "halal_certifie") - (a.verdict.status === "halal_certifie")
    )
    .slice(0, limit);
}

// Deux passes : catégorie la plus précise, puis (si trop peu de résultats) la catégorie parente,
// avec une ressemblance exigée plus forte. Les produits de la première passe restent en tête.
export async function similarAlternatives(product, fetchCategory, limit = 6) {
  const { ref, parent } = categoryPath(product);
  if (!ref) return [];
  const pool = await fetchCategory(ref);
  const first = pickAlternatives(product, pool, limit, { minSim: 0.25, need: ref });
  let result = first;
  let all = pool;
  if (first.length < 3 && parent) {
    const parentPool = await fetchCategory(parent);
    all = [...pool, ...parentPool];
    const more = pickAlternatives(product, parentPool, limit, { minSim: 0.5, need: parent })
      .filter((c) => !first.some((f) => f.code === c.code));
    result = [...first, ...more].slice(0, limit);
  }
  // Rien de mieux, mais des produits halal semblables existent : le produit est déjà parmi les mieux notés
  if (!result.length && isHalal(product) && product.health?.score) {
    const base = product.health.score.score;
    const peers = all.filter((c) => c.code !== product.code && (c.kind || "food") === (product.kind || "food") && isHalal(c) &&
      c.health?.score && similarity(product, c) >= 0.25);
    if (peers.length >= 3 && peers.every((c) => c.health.score.score <= base)) result.best = true;
  }
  return result;
}

// code : "network" (pas de réponse) ou "server" (erreur HTTP) ; message traduit par l'interface.
export class OffError extends Error {
  constructor(code, status) {
    super(code === "network" ? "Open Food Facts ne répond pas." : `Open Food Facts : erreur ${status}`);
    this.code = code;
    this.status = status;
  }
}

// Open Food Facts répond « 503 » ou « 429 » quand il est très sollicité (la recherche est limitée
// à quelques requêtes par minute) : on réessaie après une courte pause plutôt que d'afficher une erreur.
const RETRY_STATUS = new Set([429, 502, 503, 504]);
const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const id = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(id); reject(signal.reason); }, { once: true });
});

async function getJson(url, timeout = 12000, { tries = 1, signal } = {}) {
  for (let attempt = 1; ; attempt++) {
    let res;
    // Délai maximal : AbortSignal.timeout et AbortSignal.any n'existent pas partout (moteur de l'app mobile)
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    const stop = () => ctl.abort();
    signal?.addEventListener?.("abort", stop, { once: true });
    try {
      res = await fetch(url, { signal: ctl.signal });
    } catch (err) {
      if (signal?.aborted) throw err; // recherche remplacée par une autre
      if (attempt < tries) { await sleep(600 * attempt, signal); continue; }
      throw new OffError("network");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener?.("abort", stop);
    }
    if (res.status === 404) return null;
    if (RETRY_STATUS.has(res.status) && attempt < tries) { await sleep(900 * attempt * attempt, signal); continue; }
    if (!res.ok) throw new OffError("server", res.status);
    return res.json();
  }
}

// Cache partagé avec le service worker (sw.js) : fiches produits disponibles hors connexion.
export const PRODUCT_CACHE = "hs-products-v1";
const DATA_URL = typeof location !== "undefined" && /^https?:/.test(location.protocol) ? new URL("data/", location.href).href : "https://bayyinapp.com/data/";
export const MED_CACHE = "hs-med-v1"; // base des médicaments (voir sw.js)

const rawCache = new Map(); // fiches brutes : le verdict est recalculé selon les réglages
const searchCache = new Map(); // réponses de recherche de la session (moins de requêtes vers Open Food Facts)

export function createClient({ demo = false, prefs = () => DEFAULT_PREFS, medBase = MED_DATA_BASE, country = () => "FR" } = {}) {
  const show = (raw) => present(raw, prefs());
  // Recherche des produits d'une catégorie (aliments : Open Food Facts ; cosmétiques : Open Beauty Facts)
  // Produits d'une catégorie vendus dans le pays de l'utilisateur (les plus scannés d'abord), gardés pour la session.
  // Pays peu couvert par la base (moins de 15 produits) : on cherche aussi sans limite de pays.
  const catCache = new Map();
  async function categoryProducts(cat, kind) {
    const near = await categoryIn(cat, kind, countryFilter(country()));
    if (near.length >= 15 || !countryFilter(country())) return near;
    const far = await categoryIn(cat, kind, "").catch(() => []);
    const seen = new Set(near.map((p) => p.code));
    return [...near, ...far.filter((p) => !seen.has(p.code))];
  }
  async function categoryIn(cat, kind, filter) {
    const beauty = kind === "beauty";
    const url = `${beauty ? OBF_BASE : OFF_BASE}/api/v2/search?categories_tags=${encodeURIComponent(cat)}${filter}` +
      `&sort_by=unique_scans_n&page_size=${beauty ? 80 : 100}&fields=${FIELDS}`;
    if (!catCache.has(url)) {
      const job = getJson(url, 15000, { tries: 2 }).then((data) => ((data && data.products) || []).filter((p) => p.code));
      catCache.set(url, job);
      job.catch(() => catCache.delete(url));
    }
    return (await catCache.get(url)).map((p) => show(beauty ? { ...p, kind: "beauty" } : p));
  }
  const medShards = new Map();
  // Médicament : un seul petit fichier de la base publique est téléchargé (≈ 1/100)
  async function medicine(code) {
    const url = medShardUrl(code, medBase);
    if (!medShards.has(url)) {
      const p = getJson(url, 15000);
      medShards.set(url, p);
      p.catch(() => medShards.delete(url));
    }
    return medFromShard(code, await medShards.get(url));
  }
  return {
    demo,

    // -> produit présenté, ou null s'il n'existe pas
    async product(code) {
      if (rawCache.has(code)) return show(rawCache.get(code));
      let raw = null;
      const med = medSource(code);
      if (med && med.first) {
        // Base publique (référence) et, en même temps, la fiche Open Food Facts / Open Beauty Facts du
        // même code : ses photos et la liste des excipients complètent la fiche ; sans fiche dans la
        // base publique (médicament retiré, produit de parapharmacie), la fiche collaborative est montrée.
        const [drug, other] = await Promise.all([
          medicine(code).catch(() => null),
          demo ? null : (async () => {
            const data = await getJson(productUrl(code), 12000).catch(() => null);
            if (data && data.status === 1 && data.product) return { code, ...data.product };
            const beauty = await getJson(beautyUrl(code)).catch(() => null);
            return beauty && beauty.status === 1 && beauty.product ? { code, kind: "beauty", ...beauty.product } : null;
          })(),
        ]);
        raw = drug ? withProductData(drug, other) : other;
      } else if (demo) {
        raw = FIXTURES[code] || null;
      } else {
        let error = null;
        const data = await getJson(productUrl(code), 12000, { tries: 2 }).catch((e) => { error = e; return null; });
        if (data && data.status === 1 && data.product) raw = { code, ...data.product };
        else if (!error) {
          // Pas un aliment : on cherche dans Open Beauty Facts (cosmétiques, hygiène)
          const beauty = await getJson(beautyUrl(code)).catch(() => null);
          if (beauty && beauty.status === 1 && beauty.product) raw = { code, kind: "beauty", ...beauty.product };
        }
        // Code américain sans fiche, ou fiche sans composition : c'est peut-être un médicament (FDA)
        if (med && !(raw && hasList(raw))) {
          const drug = await medicine(code).catch(() => null);
          if (drug) raw = withProductData(drug, raw);
        }
        if (error && !raw) throw error;
      }
      if (!raw) return null;
      rawCache.set(code, raw);
      return show(raw);
    },

    // Recherche par nom -> { food, beauty, alt, foodFailed, beautyFailed }
    // alt : la même recherche en français, lancée aussi quand elle a été tapée dans une autre langue.
    // Les résultats sont triés par pertinence et ceux sans rapport avec la recherche sont écartés.
    // kind : "all" (aliments et cosmétiques), "food" ou "beauty" (plus de résultats du type choisi)
    async search(q, { lang = "fr", signal, kind = "all" } = {}) {
      const alt = translateQuery(q, lang);
      const queries = [q, alt].filter(Boolean);
      if (demo) {
        const all = Object.values(FIXTURES);
        const ranked = rankByRelevance(all, queries, countryTag(country()));
        const pick = (k) => (kind === "all" || kind === k ? ranked.filter((p) => (p.kind || "food") === k).map(show) : []);
        return { food: pick("food"), beauty: pick("beauty"), alt, foodFailed: false, beautyFailed: false };
      }
      const run = (base, term, size, kind) => {
        const url = `${base}/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1` +
          `&page_size=${size}&fields=${FIELDS},countries_tags,product_type`;
        if (!searchCache.has(url)) {
          // Sans le signal d'annulation : une recherche remplacée garde sa réponse en mémoire pour plus tard
          const job = getJson(url, 20000, { tries: 3 }).then((d) => ((d && d.products) || []).filter((p) => p.code));
          searchCache.set(url, job);
          job.catch(() => searchCache.delete(url)); // une erreur n'est pas gardée en mémoire
          if (searchCache.size > 40) searchCache.delete(searchCache.keys().next().value);
        }
        // Open Food Facts renvoie aussi des cosmétiques (dentifrices…) : ils gardent leur type,
        // sinon ils seraient jugés comme des aliments (ex. « alcohol » dans un dentifrice → haram à tort)
        return searchCache.get(url).then((list) => list.map((p) => (kind || p.product_type === "beauty" ? { ...p, kind: kind || "beauty" } : p)));
      };
      // Aliments : la recherche telle quelle, et sa traduction ; cosmétiques : une seule recherche.
      // Cosmétiques seuls : la recherche telle quelle et sa traduction, avec plus de résultats
      const none = Promise.resolve([]);
      const [f1, f2, b, b2] = await Promise.allSettled([
        kind === "beauty" ? none : run(OFF_BASE, q, 24),
        kind !== "beauty" && alt ? run(OFF_BASE, alt, 24) : none,
        kind === "food" ? none : run(OBF_BASE, alt || q, kind === "beauty" ? 40 : 12, "beauty"),
        kind === "beauty" && alt ? run(OBF_BASE, q, 24, "beauty") : none,
      ]);
      if (signal?.aborted) throw signal.reason;
      const ok = (r) => (r.status === "fulfilled" ? r.value : []);
      const foodFailed = kind !== "beauty" && f1.status === "rejected" && (!alt || f2.status === "rejected");
      const beautyFailed = kind !== "food" && b.status === "rejected";
      if ((foodFailed || kind === "beauty") && (beautyFailed || kind === "food")) throw (f1.status === "rejected" ? f1.reason : b.reason);
      const seen = new Set();
      const unique = (list) => list.filter((p) => (seen.has(p.code) ? false : seen.add(p.code)));
      const shown = (list) => list.map((p) => {
        rawCache.set(p.code, p);
        return show(p);
      });
      const isB = (p) => p.kind === "beauty";
      const foods = [...ok(f1), ...ok(f2)];
      return {
        food: shown(rankByRelevance(unique(foods.filter((p) => !isB(p))), queries, countryTag(country()))),
        beauty: kind === "food" ? [] : shown(rankByRelevance(unique([...ok(b), ...ok(b2), ...foods.filter(isB)]), queries, countryTag(country()))),
        alt,
        foodFailed,
        beautyFailed,
      };
    },

    // -> impact environnemental (Green-Score, ex-Eco-Score), chargé seulement quand on ouvre l'onglet
    async environment(code) {
      if (demo) return FIXTURES[code] && FIXTURES[code].env ? greenScore(FIXTURES[code].env) : null;
      if (!/^\d+$/.test(code)) return null;
      const fields = "ecoscore_grade,ecoscore_score,ecoscore_data,environmental_score_grade,environmental_score_score,environmental_score_data," +
        "labels_tags,ingredients_analysis_tags,origins_tags,origin_fr,origin,ingredients,manufacturing_places,packaging_materials_tags,packaging_recycling_tags";
      const data = await getJson(`${OFF_BASE}/api/v2/product/${code}.json?fields=${fields}`, 15000, { tries: 2 });
      return data && data.product ? greenScore(data.product) : null;
    },

    // -> fiches complètes d'un produit très proche (même nom, même marque), quand celle-ci est incomplète.
    //    Open Food Facts a souvent plusieurs fiches pour un même produit (formats, pays, anciens codes).
    async twins(product) {
      if (demo || !product || product.kind === "beauty") return [];
      const name = String(product.name || product.names?.any || "")
        .replace(/\b\d+([.,]\d+)?\s*(x\s*\d+\s*)?(l|cl|ml|g|kg|gr)\b/gi, " ")
        .replace(/\s+/g, " ").trim();
      if (name.length < 3) return [];
      const brand = String(product.brand || "").split(",")[0].trim();
      const q = brand && !normalizeText(name).includes(normalizeText(brand)) ? `${brand} ${name}` : name;
      const url = `${OFF_BASE}/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=30&fields=${FIELDS},countries_tags,product_type`;
      const data = await getJson(url, 15000, { tries: 2 });
      const list = ((data && data.products) || []).filter((p) => p.code && p.code !== product.code && p.product_type !== "beauty" && ingredientsText(p));
      // Tous les mots du nom (et la marque) doivent se retrouver dans le nom ou la marque du produit proche
      const ranked = list
        .map((p, i) => ({ p, i, s: relevance(p, q) }))
        .filter((x) => x.s >= 1 && (!brand || normalizeText(x.p.brands || "").includes(normalizeText(brand))))
        .sort((a, b) => b.s - a.s || a.i - b.i)
        .map((x) => x.p);
      return ranked.slice(0, 3).map((p) => {
        rawCache.set(p.code, p);
        return show(p);
      });
    },

    // -> alternatives du même type de produit, halal et mieux notées (vendues en France)
    async alternatives(product) {
      const kind = product.kind === "beauty" ? "beauty" : "food";
      if (demo) {
        const pool = Object.values(FIXTURES).map(show).filter((f) => (f.kind || "food") === kind);
        return similarAlternatives(product, async (cat) => pool.filter((f) => f.categories.includes(cat)));
      }
      return similarAlternatives(product, (cat) => categoryProducts(cat, kind));
    },

    // Télécharge les produits les plus scannés du pays pour les consulter hors connexion.
    // Chaque fiche est rangée dans le cache sous l'adresse exacte qu'utilisera product().
    async offlinePack({ pages = 5, pageSize = 100, onProgress } = {}) {
      if (!("caches" in globalThis)) throw new OffError("network");
      const cache = await caches.open(PRODUCT_CACHE);
      let count = 0;
      // Fichier préparé chaque semaine sur le site (data/popular.json) : un seul téléchargement, fiable
      try {
        const file = popularFile(country());
        const pack = await getJson(DATA_URL + file, 45000).catch((e) => { if (file === "popular.json") throw e; return getJson(`${DATA_URL}popular.json`, 45000); });
        const list = ((pack && pack.products) || []).filter((p) => p.code);
        await Promise.all(list.map((p) => cache.put(productUrl(p.code),
          new Response(JSON.stringify({ status: 1, code: p.code, product: p }), { headers: { "Content-Type": "application/json", "X-HS-Pack": "1" } }))));
        count = list.length;
        onProgress && onProgress(count, count);
      } catch { /* repli : la recherche d'Open Food Facts */ }
      const fromFile = count >= 100;
      for (let page = 1; !fromFile && page <= pages; page++) {
        const url = `${OFF_BASE}/api/v2/search?sort_by=unique_scans_n${countryFilter(country())}` +
          `&page_size=${pageSize}&page=${page}&fields=${FIELDS}`;
        const data = await getJson(url, 30000);
        const products = ((data && data.products) || []).filter((p) => p.code);
        await Promise.all(
          products.map((p) =>
            cache.put(
              productUrl(p.code),
              new Response(JSON.stringify({ status: 1, code: p.code, product: p }), {
                headers: { "Content-Type": "application/json", "X-HS-Pack": "1" },
              })
            )
          )
        );
        count += products.length;
        onProgress && onProgress(count, pages * pageSize);
        if (products.length < pageSize) break;
      }
      // Base des médicaments : les 100 petits fichiers, rangés dans un cache qui survit aux mises à jour de l'app
      const med = await caches.open(MED_CACHE);
      let medCount = 0;
      const keys = Array.from({ length: 100 }, (_, i) => String(i).padStart(2, "0"));
      for (let i = 0; i < keys.length; i += 10) {
        await Promise.all(
          keys.slice(i, i + 10).map(async (k) => {
            const url = `${medBase}${k}.json`;
            try {
              const res = await fetch(url, typeof AbortSignal !== "undefined" && AbortSignal.timeout ? { signal: AbortSignal.timeout(20000) } : {});
              if (!res.ok) return;
              const copy = res.clone();
              medCount += Object.keys(await res.json()).length;
              await med.put(url, copy);
            } catch {
              /* fichier manquant : ignoré */
            }
          })
        );
        onProgress && onProgress(count, pages * pageSize, medCount);
      }
      return { count, medCount };
    },
  };
}

/**
 * Quantité lisible : « 110gr » -> « 110 g », « 1,5L » -> « 1,5 L », « 6x23,5g » -> « 6 × 23,5 g ».
 * Texte libre d'Open Food Facts ; ce qui n'est pas reconnu est gardé tel quel.
 */
export function normQuantity(q) {
  if (q == null) return null;
  const s = String(q).trim();
  if (!s) return null;
  const UNITS = { g: "g", gr: "g", grs: "g", gramme: "g", grammes: "g", gram: "g", grams: "g", kg: "kg", kilo: "kg", kilos: "kg",
    mg: "mg", ml: "ml", cl: "cl", dl: "dl", l: "L", litre: "L", litres: "L", liter: "L", liters: "L", lt: "L", oz: "oz", lb: "lb" };
  return s
    .replace(/(\d)\s*[x×*]\s*(\d)/gi, "$1 × $2")
    .replace(/(\d+(?:[.,]\d+)?)\s*([a-zA-Zé]+)\.?(?=$|[\s,;)(/×-])/g, (m, n, u) => (UNITS[u.toLowerCase()] ? `${n} ${UNITS[u.toLowerCase()]}` : m))
    .replace(/\s{2,}/g, " ");
}

