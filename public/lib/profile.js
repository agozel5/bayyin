import { ingredientsText, normalize } from "./rules.js";

// Profil personnel : allergies et régime. Comparé à chaque produit pour afficher une alerte.
// Les allergènes viennent d'Open Food Facts (allergens_tags = contient, traces_tags = traces possibles).

export const PROFILE_ALLERGENS = [
  "en:gluten", "en:milk", "en:eggs", "en:nuts", "en:peanuts", "en:soybeans", "en:fish", "en:crustaceans",
  "en:molluscs", "en:celery", "en:mustard", "en:sesame-seeds", "en:sulphur-dioxide-and-sulphites", "en:lupin",
];
export const DIETS = ["vegetarian", "vegan"];
export const EMPTY_PROFILE = { allergens: [], diet: null };

const MEAT_FLAGS = ["porc", "viande", "extrait_viande", "sang", "gelatine", "e441", "e542", "enzymes_animales", "e120", "e904",
  "cosm_porc", "cosm_gelatine", "cosm_suif", "cosm_carmin", "cosm_animal"];

export const hasProfile = (profile) => !!(profile && ((profile.allergens && profile.allergens.length) || profile.diet));

// Allergènes lus dans le texte, quand la fiche n'en déclare pas (photo d'étiquette, fiche incomplète).
// Mieux vaut une alerte de trop qu'une allergie manquée.
const ALLERGEN_WORDS = {
  "en:gluten": /\b(ble|froment|wheat|gluten|seigle|rye|orge|barley|avoine|oats?|epeautre|spelt|kamut|bugday|arpa|cavdar|yulaf|trigo|cebada|centeno|frumento|grano|orzo|segale|tarwe|gerst|rogge|weizen|gerste|roggen|dinkel|gandum)\b/,
  "en:milk": /\b(lait|laits|milk|lactose|lactoserum|whey|beurre|butter|creme|cream|fromages?|cheese|yaourt|yogh?o?urt|caseine?s?|casein|caseinates?|sut|peynir|tereyagi|leche|latte|melk|milch|kase|nata|panna|room|boter|sahne|susu)\b/,
  "en:eggs": /\b(oeufs?|eggs?|yumurta|huevos?|uovo|uova|eieren|eier|ei|albumine?|telur)\b/,
  "en:nuts": /\b(noisettes?|amandes?|noix|cajou|pistaches?|hazelnuts?|almonds?|walnuts?|cashews?|pistachios?|pecans?|macadamia|findik|badem|ceviz|antep fistigi|avellanas?|almendras?|nueces|nocciole|mandorle|noci|hazelnoten|amandelen|walnoten|haselnuss\w*|mandeln?|walnuss\w*|kacang mete)\b/,
  "en:peanuts": /\b(arachides?|cacahuetes?|cacahouetes?|peanuts?|yer fistigi|mani|arachidi|pinda\w*|erdnuss\w*|kacang tanah)\b/,
  "en:soybeans": /\b(soja|soy|soya|soia|kedelai)\b/,
  "en:fish": /\b(poissons?|fish|cabillaud|saumon|thon|anchois|sardines?|maquereau|merlu|colin|salmon|tuna|cod|anchov\w*|balik|pescado|pesce|vis|fisch|ikan)\b/,
  "en:crustaceans": /\b(crevettes?|crabes?|homards?|langoustines?|ecrevisses?|shrimps?|prawns?|crabs?|lobsters?|karides|gambas?|camarones?|gamberi|garnalen|garnelen|krebs|udang)\b/,
  "en:molluscs": /\b(moules?|huitres?|calamars?|poulpes?|seiches?|bulots?|escargots?|mussels?|oysters?|squid|octopus|clams?|midye|istiridye|mejillones|cozze|mosselen|muscheln|tintenfisch)\b/,
  "en:celery": /\b(celeri|celery|kereviz|apio|sedano|selderij|sellerie)\b/,
  "en:mustard": /\b(moutarde|mustard|hardal|mostaza|senape|mosterd|senf|mustar)\b/,
  "en:sesame-seeds": /\b(sesame|tahini|tahin|susam|sesamo|sesam|wijen)\b/,
  "en:sulphur-dioxide-and-sulphites": /\b(sulfites?|sulphites?|anhydride sulfureux|sulfur dioxide|disulfite|metabisulfite|e ?22[0-8])\b/,
  "en:lupin": /\b(lupin|lupins|lupine|lupino|acı bakla)\b/,
};
const NOT_ALLERGEN = /\b(sans gluten|gluten.?free|glutensiz|sin gluten|senza glutine|glutenvrij|glutenfrei|noix de coco|noix de muscade|coconut|nutmeg|beurre de cacao|cocoa butter|beurre de karite|shea butter|lait de coco|coconut milk|creme de coco|lait d.?amande|peanut free|sans arachide)\b/g;
const TRACES = /(traces?|peut contenir|may contain|puede contener|puo contenere|kann spuren|kan sporen|icerebilir|eser miktarda|fabrique dans un atelier|produced in a factory)/;
export function allergensFromText(text) {
  const n = normalize(text).replace(NOT_ALLERGEN, " ");
  const m = n.match(TRACES);
  const main = m ? n.slice(0, m.index) : n, rest = m ? n.slice(m.index) : "";
  const pick = (part) => Object.keys(ALLERGEN_WORDS).filter((k) => ALLERGEN_WORDS[k].test(part));
  const contains = pick(main);
  return { contains, traces: pick(rest).filter((k) => !contains.includes(k)) };
}

// raw : fiche brute (allergens_tags, traces_tags, ingredients_analysis_tags) ; verdict : sortie de classify.
// Résultat : { contains, traces, diet: null | { id, level: "no" | "maybe" }, alert: "no" | "maybe" | null }
export function checkProfile(raw, verdict, profile) {
  const out = { contains: [], traces: [], diet: null, alert: null };
  if (!hasProfile(profile) || !raw || raw.kind === "medicine") return out;
  const mine = new Set(profile.allergens || []);
  // Pas d'allergènes déclarés mais une liste d'ingrédients (photo, fiche incomplète) : on les cherche dans le texte
  const declared = (raw.allergens_tags || []).length || (raw.traces_tags || []).length;
  const text = declared ? "" : ingredientsText(raw);
  const found = text ? allergensFromText(text) : null;
  const contains = new Set((found ? found.contains : raw.allergens_tags || []).filter((t) => mine.has(t)));
  out.contains = [...contains];
  out.traces = [...new Set((found ? found.traces : raw.traces_tags || []).filter((t) => mine.has(t) && !contains.has(t)))];
  out.fromText = !!found;

  if (profile.diet) {
    const a = raw.ingredients_analysis_tags || [];
    const animal = ((verdict && verdict.flags) || []).some((f) => MEAT_FLAGS.includes(f.id) && f.severity !== "info");
    if (profile.diet === "vegetarian") {
      if (a.includes("en:non-vegetarian") || animal) out.diet = { id: "vegetarian", level: "no" };
      else if (a.includes("en:maybe-vegetarian")) out.diet = { id: "vegetarian", level: "maybe" };
    } else if (profile.diet === "vegan") {
      if (a.includes("en:non-vegan") || a.includes("en:non-vegetarian") || animal) out.diet = { id: "vegan", level: "no" };
      else if (a.includes("en:maybe-vegan")) out.diet = { id: "vegan", level: "maybe" };
    }
  }
  if (out.contains.length || (out.diet && out.diet.level === "no")) out.alert = "no";
  else if (out.traces.length || out.diet) out.alert = "maybe";
  return out;
}
