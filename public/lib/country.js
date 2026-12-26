// Pays de l'utilisateur : produits populaires, alternatives et recherche viennent d'abord de son pays.
// Le pays vient de la région réglée sur le téléphone (aucune localisation).

// Étiquette « pays » d'Open Food Facts
export const OFF_COUNTRY = {
  FR: "france", BE: "belgium", CH: "switzerland", LU: "luxembourg", DE: "germany", AT: "austria", NL: "netherlands",
  GB: "united-kingdom", IE: "ireland", ES: "spain", IT: "italy", PT: "portugal", SE: "sweden", DK: "denmark", NO: "norway", PL: "poland",
  US: "united-states", CA: "canada", AU: "australia", MA: "morocco", DZ: "algeria", TN: "tunisia", TR: "turkey",
  RE: "reunion", GP: "guadeloupe", MQ: "martinique", GF: "french-guiana",
};
// Pays qui ont leur propre fichier de produits populaires (data/popular/XX.json), construit chaque semaine
export const POPULAR_COUNTRIES = ["FR", "BE", "CH", "DE", "NL", "GB", "ES", "IT", "AT", "US", "CA", "MA"];
const POPULAR_NEAR = { LU: "BE", IE: "GB", DZ: "MA", TN: "MA", RE: "FR", GP: "FR", MQ: "FR", GF: "FR", YT: "FR", MC: "FR" };

/** « fr-BE », « fr_CH », « ar-Latn-MA » -> « BE », « CH », « MA » ; null si la région manque. */
export function regionOf(tag) {
  const m = String(tag || "").match(/[-_]([A-Za-z]{2})(?=$|[-_])/);
  return m ? m[1].toUpperCase() : null;
}
export const cleanCountry = (cc) => (/^[A-Za-z]{2}$/.test(cc || "") ? String(cc).toUpperCase() : "FR");
/** Étiquette Open Food Facts du pays, ou null : la recherche se fait alors sans limite de pays. */
export const countryTag = (cc) => (OFF_COUNTRY[cleanCountry(cc)] ? `en:${OFF_COUNTRY[cleanCountry(cc)]}` : null);
export const countryFilter = (cc) => (countryTag(cc) ? `&countries_tags=${countryTag(cc)}` : "");
/** Fichier de produits populaires à télécharger pour ce pays */
export function popularFile(cc) {
  const c = cleanCountry(cc);
  const k = POPULAR_COUNTRIES.includes(c) ? c : POPULAR_NEAR[c] || (OFF_COUNTRY[c] ? "GB" : "FR");
  return k === "FR" ? "popular.json" : `popular/${k}.json`;
}
