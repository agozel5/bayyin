// Choix de l'école : les quatre écoles, puis les deux avis généraux à part. Réglages et premier lancement.
import React from "react";
import { View, Pressable, useWindowDimensions } from "react-native";
import { textScale } from "./Text";
import { Txt, Muted } from "./ui";
import { Glyph } from "./Art";
import { C, R, dir } from "../theme";
import { t } from "../i18n";
import { haptic } from "../motion";
import { SCHOOLS } from "../core";
import { getSettings, setSchool } from "../storage";
import { FOUR_SCHOOLS } from "../../../public/lib/schools.js";

function Choice({ s, sub, wide, onPick }) {
  const on = getSettings().school === s;
  return (
    <Pressable onPress={() => { if (on) return; haptic.tap(); setSchool(s); onPick && onPick(s); }} accessibilityRole="radio" accessibilityState={{ checked: on }}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: wide ? "100%" : "46%", minHeight: 50, flexDirection: dir().row, alignItems: "center", gap: 6, paddingHorizontal: 13, paddingVertical: 11, borderRadius: R.md, borderWidth: 2, borderColor: on ? C.brand : C.line, backgroundColor: on ? C.brandSoft : pressed ? C.tint : C.surface })}>
      <View style={{ flex: 1, gap: 1 }}>
        <Txt style={{ fontWeight: "800", fontSize: 15.5 }}>{t(`school.${s}`)}</Txt>
        {sub ? <Muted style={{ fontSize: 12.5, lineHeight: 17 }}>{sub}</Muted> : null}
      </View>
      {on ? <Glyph name="check" size={18} color={C.brand} width={3} /> : null}
    </Pressable>
  );
}

export default function SchoolPicker({ onPick, labelStyle }) {
  // Une seule colonne si le mot le plus long ne tient pas dans une moitié (petit écran, grands caractères, allemand…)
  const { width, fontScale } = useWindowDimensions();
  const longest = Math.max(...Object.keys(SCHOOLS).flatMap((s) => t(`school.${s}`).split(/\s+/).map((w) => w.length)));
  const wide = longest * 8.8 * textScale() * Math.min(fontScale, 1.4) + 54 > (width - 84) / 2;
  const grid = { flexDirection: dir().row, flexWrap: "wrap", gap: 8 };
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      <View style={grid}>{FOUR_SCHOOLS.map((s) => <Choice key={s} s={s} wide={wide} onPick={onPick} />)}</View>
      <Muted style={[{ fontSize: 14, fontWeight: "700", marginTop: 6 }, labelStyle]}>{t("rel.none")}</Muted>
      <View style={grid}>{["standard", "prudent"].map((s) => <Choice key={s} s={s} sub={t(`rel.${s}`)} wide={wide} onPick={onPick} />)}</View>
    </View>
  );
}
