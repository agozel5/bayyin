// Comptage anonyme des utilisateurs actifs — DÉSACTIVÉ tant que app.json › extra.pingUrl est vide.
// Au plus 1 envoi par jour et par téléphone. Contenu : plateforme + version de l'app. Rien d'autre :
// pas d'identifiant, pas de compte, pas de produit scanné, pas de position, pas de langue.
// (Le serveur voit forcément l'adresse IP de la requête : choisir un service qui ne la conserve pas.)
// À n'activer qu'après avoir mis à jour la politique de confidentialité, la fiche des stores
// (« aucun outil d'analyse ») et les déclarations App Privacy (Apple) / Sécurité des données (Google).
import Constants from "expo-constants";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const X = (Constants.expoConfig && Constants.expoConfig.extra) || {};
const URL_PING = String(X.pingUrl || "").trim();
const KEY = "bayyin:ping";

export async function pingActive() {
  if (!URL_PING) return;
  try {
    const day = new Date().toISOString().slice(0, 10);
    if ((await AsyncStorage.getItem(KEY)) === day) return;
    const v = (Constants.expoConfig && Constants.expoConfig.version) || "";
    const sep = URL_PING.includes("?") ? "&" : "?";
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`${URL_PING}${sep}p=${Platform.OS}&v=${encodeURIComponent(v)}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (res.ok) await AsyncStorage.setItem(KEY, day);
  } catch {
    /* hors connexion : on réessaiera à la prochaine ouverture */
  }
}
