// Médicaments : bases officielles, réduites par scripts/build-medicaments*.mjs en petits fichiers JSON
//   { "<code>": [nom, forme, titulaire, identifiant de la notice, composition, voie] }
//
//  - France   : Base de données publique des médicaments (ANSM / HAS), code CIP13 (34009…). Pas d'excipients.
//  - Espagne  : CIMA (AEMPS), code 847000 + code national + clé. Forme seulement : CIMA ne publie que les
//               excipients à déclaration obligatoire, la gélatine n'y figure pas.
//  - États-Unis : openFDA (FDA), code UPC de la boîte. Composition complète.
//
// Sans liste d'excipients, le verdict s'appuie sur la forme (une gélule a presque toujours une enveloppe
// en gélatine) ; avec la composition, il s'appuie sur elle. Toujours avec un lien vers la notice officielle.

import { normalize, SCHOOLS, DEFAULT_PREFS, TOPIC_OF, SEVERITY_OF, classify, ADDITIVES, namedAdditives } from "./rules.js";

// GitHub Pages : hébergement conçu pour un grand nombre de téléchargements (le site sert les mêmes fichiers)
export const MED_DATA_BASE = "https://bayyinapp.com/data/med/";
export const isMedicineCode = (code) => /^34009\d{8}$/.test(String(code || ""));
export const isSpanishMedicineCode = (code) => /^847000\d{7}$/.test(String(code || ""));
export const medNoticeUrl = (cis) => `https://base-donnees-publique.medicaments.gouv.fr/medicament/${cis}/extrait`;

export const MED_SOURCES = {
  FR: { dir: "med/", name: "Base de données publique des médicaments (ANSM, HAS)", notice: medNoticeUrl },
  ES: { dir: "med-es/", name: "CIMA (AEMPS)", notice: (id) => `https://cima.aemps.es/cima/publico/detalle.html?nregistro=${id}` },
  US: { dir: "med-us/", name: "openFDA, DailyMed (FDA)", notice: (id) => `https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=${id}` },
};

const bare = (code) => String(code || "").replace(/\D/g, "").replace(/^0+/, ""); // UPC-A : « 0123… » = « 123… »
export const medShard = (code) => String(code).slice(-3, -1); // deux chiffres avant la clé de contrôle

/**
 * Base officielle à consulter pour ce code, ou null.
 * first : le code est réservé aux médicaments, on la consulte d'office ; sinon (UPC américain, le même
 * que pour un aliment) seulement quand les bases collaboratives n'ont pas de fiche complète.
 */
export function medSource(code) {
  if (isMedicineCode(code)) return { src: "FR", key: String(code), first: true };
  if (isSpanishMedicineCode(code)) return { src: "ES", key: String(code), first: true };
  const b = bare(code);
  if (/^\d{12,14}$/.test(String(code || "")) && b.length >= 10 && b.length <= 12) return { src: "US", key: b, first: false };
  return null;
}
export function medShardUrl(code, base = MED_DATA_BASE) {
  const s = medSource(code) || { src: "FR", key: code };
  return `${base.replace(/med\/$/, "")}${MED_SOURCES[s.src].dir}${medShard(s.key)}.json`;
}
/** Fiche brute trouvée dans un petit fichier, ou null */
export function medFromShard(code, shard) {
  const s = medSource(code);
  const row = s && shard && shard[s.key];
  if (!row) return null;
  // Dentifrice, déodorant, crème solaire : la FDA les classe avec les médicaments, mais ce sont des cosmétiques
  // pour nous. Les codes en 3 (National Drug Code) restent des médicaments.
  if (s.src === "US" && /^(topical|dental|cutaneous)$/.test(row[5] || "") && !(s.key.length === 12 && s.key[0] === "3"))
    return { code, kind: "beauty", product_name: row[0], brands: row[2] || "", ingredients_text: row[4], ingredients_text_en: row[4], lang: "en", med_src: s.src, med_cis: row[3] };
  return medicineRaw(code, row, s.src);
}

// Fiche « brute » au même format que les autres produits, pour l'historique et les réglages.
export function medicineRaw(code, row, src = "FR") {
  const [name, form, holder, cis, comp, route] = row;
  const out = { code, kind: "medicine", product_name: name, brands: holder || "", med_form: form || "", med_cis: cis || "" };
  if (src !== "FR") out.med_src = src;
  if (comp) out.med_comp = comp;
  if (route) out.med_route = route;
  return out;
}

// Fiche Open Food Facts / Open Beauty Facts du même code (photos, liste des excipients recopiée
// par un contributeur) : ajoutée à la fiche de la base publique, qui reste la référence.
const EXTRA_KEYS = ["image_front_small_url", "image_front_url", "image_ingredients_url", "quantity", "ingredients_text", "ingredients_text_fr", "lang"];
export function withProductData(med, other) {
  if (!med || !other) return med || null;
  if (med.kind === "beauty") return { ...med, ...Object.fromEntries(Object.entries(other).filter(([, v]) => v !== "" && v != null)), kind: "beauty" };
  const out = { ...med };
  for (const k of EXTRA_KEYS) if (other[k] && !out[k]) out[k] = other[k];
  if (other.product_name_fr || other.product_name) out.alt_name = other.product_name_fr || other.product_name;
  return out;
}

const FORM_RULES = [
  // Enveloppe en gélatine, sauf mention végétale (hypromellose, « végétale »)
  { id: "med_gelule", severity: "mashbouh", match: /\b(gelules?|capsules? molles?|capsules?|capsulas?)\b/, exclude: /\b(vegetale?s?|hypromellose|hipromelosa|hpmc|pullulan)\b/ },
  // Formes liquides à boire : l'éthanol est un excipient fréquent
  { id: "med_alcool", severity: "info", match: /\b(sirop|solution buvable|suspension buvable|gouttes buvables|elixir|teinture|solution pour pulverisation buccale|jarabe|solucion oral|suspension oral|gotas orales|tintura)\b/ },
];

// Principes actifs d'origine porcine (OCI, résolution 210, 2015 : permis en cas de nécessité)
const PORCINE = /\b(heparin[ae]?|enoxaparin[ae]?|dalteparin[ae]?|tinzaparin[ae]?|nadroparin[ae]?|bemiparin[ae]?|pancreatin[ae]?|pancrelipas[ae]|poractant|porcine|sus scrofa)\b/;

// Composition officielle (anglais, noms chimiques) : ingrédient -> règle
const FISH_GELATIN = /\b(fish gelatine?|gelatine?[ ,(]{0,3}(derived )?(from )?fish)\b/g;
const OTHER_ALCOHOL = /\b(benzyl|cetyl|cetearyl|cetostearyl|stearyl|polyvinyl|isopropyl|lanolin|lauryl|oleyl|myristyl|behenyl|batyl|caprylyl|phenyl\w*|cinnamyl|wool|wax|sugar|arachidyl|undecyl\w*|butyl|dichlorobenzyl|denatonium)[ -]alcohols?\b|\balcohol[- ]free\b|\b(no|free of|without) alcohol\b/g;
const ALCOHOL = /\b(ethanol|ethyl alcohol|alcohol)\b/;
export function compositionFlags(comp, route = "") {
  const s = normalize(comp);
  const out = [];
  if (/\bgelatin[ae]?\b/.test(s.replace(FISH_GELATIN, " "))) out.push({ id: "gelatine", severity: "mashbouh" });
  for (const code of namedAdditives(s)) if (code !== "e542") out.push({ id: code, code: code.toUpperCase(), severity: "mashbouh", group: ADDITIVES[code].group || null });
  if (PORCINE.test(s)) out.push({ id: "med_porcin", severity: "mashbouh" });
  // L'alcool ne compte que dans un produit que l'on avale
  if (/oral/i.test(route) && ALCOHOL.test(s.replace(OTHER_ALCOHOL, " "))) out.push({ id: "med_ethanol", severity: "info" });
  return out;
}

export function classifyMedicine(product, prefs = DEFAULT_PREFS) {
  const topics = { ...SCHOOLS.standard, ...((prefs && prefs.topics) || {}) };
  const form = normalize(product.med_form);
  const flags = [];
  // Sujet débattu : la sévérité suit le réglage, sans jamais aller jusqu'à « haram » pour un médicament
  // (toutes les instances consultées l'autorisent en cas de nécessité). L'alcool d'un médicament reste
  // une information : il ne change pas le verdict à lui seul.
  const add = (f, group) => {
    if (flags.some((x) => x.id === f.id)) return;
    const topic = group === "gras" ? "derives" : TOPIC_OF[f.id];
    if (topic) {
      const base = f.severity;
      f.topic = topic;
      f.decision = topics[topic];
      f.severity = base === "info" && f.decision !== "interdit" ? "info" : SEVERITY_OF[f.decision];
      if (f.severity === "haram") f.severity = "mashbouh";
    }
    flags.push(f);
  };
  if (PORCINE.test(normalize(product.product_name))) add({ id: "med_porcin", severity: "mashbouh", source: product.product_name });
  const known = !!product.med_comp;
  if (known) {
    for (const f of compositionFlags(product.med_comp, product.med_route)) add({ ...f, source: "" }, f.group);
  } else {
    for (const rule of FORM_RULES) {
      if (!rule.match.test(form) || (rule.exclude && rule.exclude.test(form))) continue;
      add({ id: rule.id, severity: rule.severity, source: product.med_form });
    }
  }
  // Excipients recopiés depuis la boîte (Open Food Facts) : analysés comme une liste d'ingrédients
  let readList = known;
  if (!known && (product.ingredients_text || product.ingredients_text_fr)) {
    try {
      const r = classify({ ...product, kind: undefined }, prefs);
      readList = true;
      for (const f of r.flags || []) flags.push({ ...f, severity: f.severity === "haram" ? "mashbouh" : f.severity });
    } catch { /* liste illisible */ }
  }
  const status = flags.some((f) => f.severity === "mashbouh") ? "mashbouh" : readList ? "halal_probable" : "inconnu";
  const notes = [...(known ? [] : [status === "inconnu" ? "med_excipients" : "med_notice"]), "med_necessity"];
  return { status, certification: null, flags, notes, vegan: false, vegetarian: false };
}
