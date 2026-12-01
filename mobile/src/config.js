// Réglages du propriétaire (app.json › expo.extra) :
//  - contactEmail : reçoit les avis et les signalements d'erreur ; vide = ces liens sont masqués ;
//  - site : nom de domaine du site (ex. "https://bayyin.app/") pour les liens de partage et le QR code ;
//    vide = le partage se fait sans lien.
import Constants from "expo-constants";
import { Platform } from "react-native";

const X = (Constants.expoConfig && Constants.expoConfig.extra) || {};
export const CONTACT_EMAIL = String(X.contactEmail || "").trim();
export const SITE = String(X.site || "").trim().replace(/\/?$/, (m) => (X.site ? "/" : ""));
// Adresse du site (pages légales, partage de l'app) : celle d'app.json si elle est remplie, sinon le site actuel
export const WEB = SITE || "https://agozel5.github.io/bayyin/";
// Lien de l'app à partager (message, QR code, carte de partage) : la page de l'app sur le store du téléphone,
// ou le site s'il a son propre nom de domaine (app.json › extra.site). Jamais l'adresse GitHub.
export const IOS_APP_ID = "6828549276";
export const ANDROID_PACKAGE = "io.github.agozel5.bayyin";
export const APP_URL = SITE || (Platform.OS === "android"
  ? `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`
  : `https://apps.apple.com/app/id${IOS_APP_ID}`);
export const mailto = (subject, body = "") =>
  CONTACT_EMAIL ? `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ""}` : null;
