// Pastille d'allergène : une coche remplace le dessin quand elle est choisie (la couleur seule se voit mal).
// compact : sans dessin, pour les profils de la famille.
import React from "react";
import { View, Pressable } from "react-native";
import { Text } from "./Text";
import { Art, Glyph } from "./Art";
import { C, dir } from "../theme";
import { t } from "../i18n";
import { ALLERGEN_ART } from "../../../public/lib/rank-art.js";

export default function AllergenChip({ id, on, onPress, compact, background = "transparent" }) {
  const d = compact ? 18 : 26;
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t(`allergen.${id}`)}
      style={{ flexDirection: dir().row, alignItems: "center", gap: compact ? 5 : 7, paddingVertical: compact ? 6 : 7, paddingHorizontal: compact ? 11 : 9, borderRadius: 99, borderWidth: 1.5, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brandSoft : background }}>
      {on || !compact ? (
        <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: on ? C.brand : C.artBg, alignItems: "center", justifyContent: "center" }}>
          {on ? <Glyph name="check" size={compact ? 11 : 15} color="#fff" width={3.6} /> : <Art xml={ALLERGEN_ART[id]} size={20} />}
        </View>
      ) : null}
      <Text style={{ fontWeight: "700", fontSize: compact ? 13.5 : 14, color: on ? C.brandDark : C.fg }}>{t(`allergen.${id}`)}</Text>
    </Pressable>
  );
}
