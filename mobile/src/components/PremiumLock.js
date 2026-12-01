// Cadenas doré des fonctions Premium : visible tant que l'utilisateur n'est pas abonné
// (et seulement si Premium est en vente sur ce téléphone). Se met à jour dès l'achat.
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Glyph } from "./Art";
import { Text } from "./Text";
import { premiumEnabled, isPremium, onPremium } from "../premium";
import { t } from "../i18n";

const LOCK = '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>';
export const GOLD = "#D9A21B";

/** true quand les fonctions Premium sont verrouillées ; l'écran se redessine à l'achat ou à l'expiration */
export function useLocked() {
  const [, set] = useState(0);
  useEffect(() => onPremium(() => set((n) => n + 1)), []);
  return premiumEnabled() && !isPremium();
}

/** Pastille ronde à poser dans le coin d'une icône */
export function LockDot({ size = 22, border = "#fff" }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: GOLD, borderWidth: 2, borderColor: border, alignItems: "center", justifyContent: "center" }}>
      <Glyph paths={LOCK} size={size * 0.52} color="#fff" width={2.6} />
    </View>
  );
}

/** Étiquette « Premium » avec cadenas, à droite d'une ligne */
export function LockTag() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: GOLD + "22" }}>
      <Glyph paths={LOCK} size={12} color="#B8860F" width={2.4} />
      <Text style={{ fontSize: 11.5, fontWeight: "800", color: "#B8860F" }}>{t("premium.locked")}</Text>
    </View>
  );
}
