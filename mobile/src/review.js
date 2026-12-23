// Demande d'avis (fenêtre officielle d'Apple ou de Google), une seule fois, après quelques fiches réussies.
import { IOS_APP_ID, ANDROID_PACKAGE } from "./config";
import { Platform, Linking } from "react-native";
import { getSettings, setSettings } from "./storage";
import { promoScan } from "./promo";

// Apple et Google limitent eux-mêmes l'affichage ; on reste sous la règle d'Apple (3 fois par an au plus) :
// première demande après 6 fiches, puis au plus une fois tous les 4 mois et 20 fiches plus tard, 3 fois au total.
const FIRST_AT = 6, GAP_SCANS = 20, GAP_DAYS = 120, MAX_ASKS = 3;

export function countScan(status) {
  promoScan();
  const st = getSettings();
  const scans = (st.scans || 0) + 1;
  setSettings({ scans });
  if (Platform.OS === "web" || st.reviewRated) return;
  const asks = st.reviewAsks || (st.reviewAsked ? 1 : 0);
  if (asks >= MAX_ASKS || scans < FIRST_AT) return;
  if (asks > 0) {
    const last = st.reviewAsked || 0;
    if (Date.now() - last < GAP_DAYS * 86400000) return;
    if (scans - (st.reviewAskedAt || 0) < GAP_SCANS) return;
  }
  if (status !== "halal_certifie" && status !== "halal_probable") return; // un bon moment : un verdict clair et positif
  setSettings({ reviewAsked: Date.now(), reviewAsks: asks + 1, reviewAskedAt: scans });
  setTimeout(async () => {
    try {
      const StoreReview = require("expo-store-review");
      if (await StoreReview.hasAction()) await StoreReview.requestReview();
    } catch { /* indisponible */ }
  }, 2500);
}

// « Donner mon avis » (Réglages) : ouvre la page de l'app sur le store, directement sur la rédaction
// d'un avis ; si le store ne s'ouvre pas, on demande la fenêtre de notation du système.
export async function rateApp() {
  setSettings({ reviewRated: Date.now() }); // il a donné son avis lui-même : on ne redemande plus
  const url = Platform.OS === "ios" ? `itms-apps://apps.apple.com/app/id${IOS_APP_ID}?action=write-review` : `market://details?id=${ANDROID_PACKAGE}`;
  try { await Linking.openURL(url); return; } catch { /* store indisponible */ }
  try {
    const StoreReview = require("expo-store-review");
    if (await StoreReview.hasAction()) await StoreReview.requestReview();
  } catch { /* indisponible */ }
}
