// Taille du nom de langue dans les cases du choix de langue (Réglages et accueil).
// Sur iOS, adjustsFontSizeToFit réduisait certains noms bien trop (« اردو », « Bahasa Indonesia ») :
// la taille dépend donc seulement de la longueur du nom, et les noms très longs passent sur deux lignes.
import { Platform } from "react-native";
import { LANG_NAMES } from "./core";

const len = (l) => (LANG_NAMES[l] || "").length;

export function langNameSize(l, base) {
  const n = len(l);
  return n >= 12 ? base - 2 : n >= 10 ? base - 0.5 : base;
}

export function langNameFit(l, base) {
  const two = len(l) >= 15;
  const props = { numberOfLines: two ? 2 : 1, maxFontSizeMultiplier: 1.2 };
  // Android : la réduction automatique fonctionne bien et évite qu'un nom passe à la ligne avec une police système plus grande
  if (Platform.OS === "android" && !two) Object.assign(props, { adjustsFontSizeToFit: true, minimumFontScale: 0.75 });
  return props;
}
