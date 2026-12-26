// Pays du téléphone (réglage de région, sans localisation) : voir public/lib/country.js
import { getLocales } from "expo-localization";
import { cleanCountry } from "../../public/lib/country.js";

let cc = null;
export function deviceCountry() {
  if (!cc) {
    try { cc = cleanCountry((getLocales().find((l) => l.regionCode) || {}).regionCode); } catch { cc = "FR"; }
  }
  return cc;
}
