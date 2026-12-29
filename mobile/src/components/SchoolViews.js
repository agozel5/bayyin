// Avis des quatre écoles sur un ingrédient débattu : résumé dans la carte, détail (livres, pages, explication) dans un panneau.
import React, { useState } from "react";
import { View, Pressable, Modal, ScrollView, Animated, Linking, Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, textScale } from "./Text";
import { Glyph } from "./Art";
import { Txt, Muted, Btn } from "./ui";
import { C, R, SEV_COLORS, dir } from "../theme";
import { t } from "../i18n";
import { getSettings } from "../storage";
import { haptic } from "../motion";
import { useDragDown, SheetHead } from "./DragDown";
import { SCHOOL_VIEWS, SCHOOL_VIEWS_LIVE, FOUR_SCHOOLS, SHORT_TEXT, sameEverywhere, refText } from "../../../public/lib/schools.js";

const colorsOf = (d) => ({ permis: [C.cert, C.brandSoft], interdit: SEV_COLORS.haram })[d] || SEV_COLORS.mashbouh;

function SchoolRow({ s, view, mine, first }) {
  const [d, refs, note] = view;
  const [fg, bg] = colorsOf(d);
  return (
    <View accessible style={{ paddingHorizontal: 12, paddingVertical: 10, gap: 3, borderTopWidth: first ? 0 : 1, borderTopColor: C.line, backgroundColor: mine ? C.brandSoft : C.surface }}>
      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 8 }}>
        <Txt style={{ flex: 1, fontWeight: "800", fontSize: 14.5 }}>
          {t(`school.${s}`)}{mine ? <Text style={{ fontSize: 12, fontWeight: "700", color: C.brand }}>{"  "}{t("schools.yours")}</Text> : null}
        </Txt>
        <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, backgroundColor: mine && d === "permis" ? C.surface : bg }}>
          <Text style={{ color: fg, fontSize: 12, fontWeight: "800" }}>{t(`decision.${d}`)}</Text>
        </View>
      </View>
      {note ? <Muted style={{ fontSize: 13, lineHeight: 18 }}>{t(`schools.n.${note}`)}</Muted> : null}
      <Muted style={{ fontSize: 12.5, lineHeight: 17 }}>{refs.length ? refText(refs, getSettings().lang) : t("schools.no_ref")}</Muted>
    </View>
  );
}

const box = () => ({ borderWidth: 1, borderColor: C.line, borderRadius: R.md, overflow: "hidden" });

/** Les quatre écoles en détail : avis, livre et page, lien de comparaison */
export function SchoolTable({ v }) {
  const mine = getSettings().school;
  const ar = ["ar", "ur"].includes(getSettings().lang);
  const src = { kuwait: t("schools.kuwait"), dar: ar ? "دار الإفتاء المصرية" : "Dar al-Ifta", dorar: ar ? "الدرر السنية" : "Dorar" }[v.compare.src];
  return (
    <>
      <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t(sameEverywhere(v) ? "schools.lead_same" : "schools.lead")}</Muted>
      {v.about ? <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t(`schools.about.${v.about}`)}</Muted> : null}
      <View style={box()}>{FOUR_SCHOOLS.map((s, i) => <SchoolRow key={s} s={s} view={v[s]} mine={s === mine} first={!i} />)}</View>
      <Muted style={{ fontSize: 13, lineHeight: 19 }}>
        {t("schools.compare")} :{" "}
        <Text onPress={() => Linking.openURL(v.compare.url).catch(() => {})} accessibilityRole="link" style={{ color: C.brand, textDecorationLine: "underline" }}>{[src, v.compare.p].filter(Boolean).join(ar ? "، " : ", ")}</Text>
      </Muted>
    </>
  );
}

// Caché aux utilisateurs tant que les avis ne sont pas relus ; visible dans l'aperçu web, qui n'est pas distribué,
// et sur un téléphone où l'on a touché 7 fois le titre « Mon école » (aperçu pour le propriétaire et le relecteur)
export const hasSchoolViews = (f) => !!SCHOOL_VIEWS[f.id] && !f.covered && (SCHOOL_VIEWS_LIVE || Platform.OS === "web" || getSettings().schoolPreview);

// Même chose pour un sujet de réglage (« vinaigre », « escargot »…)
export const viewsOfTopic = (topic) => { const id = topic === "vinaigre" ? "vinaigre_vin" : topic; return hasSchoolViews({ id }) ? SCHOOL_VIEWS[id] : null; };

// Un signe et un mot en plus de la couleur, pour les personnes daltoniennes
export const SIGN = { permis: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', interdit: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>' };
export const DOUBT = '<path d="M12 5v9M12 18.4v.4"/>';

/** Les quatre écoles d'un coup d'œil ; sur deux lignes si les mots sont longs ou les caractères grands */
function Tiles({ v }) {
  const { width, fontScale } = useWindowDimensions();
  const items = FOUR_SCHOOLS.map((s) => ({ s, d: v[s][0], name: t(`school.${s}`), word: t(`decision.${v[s][0]}`) }));
  const need = Math.max(...items.map((i) => Math.max(i.name.length * 5.9, i.word.length * 5.9 + 15))) * textScale() * Math.min(fontScale, 1.3) + 8;
  const wide = need > (width - 106) / 4;
  return (
    <View style={{ flexDirection: dir().row, flexWrap: "wrap", gap: 6, marginTop: 4 }}>
      {items.map(({ s, d, name, word }) => {
        const [fg, bg] = colorsOf(d);
        return (
          <View key={s} accessible style={{ flexGrow: 1, flexBasis: wide ? "46%" : 0, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 3, alignItems: "center", gap: 2, backgroundColor: bg }}>
            <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 12.5, fontWeight: "700", color: C.fg }}>{name}</Text>
            <View style={{ flexDirection: dir().row, alignItems: "center", gap: 2 }}>
              <Glyph paths={SIGN[d] || DOUBT} size={11} color={fg} width={3.4} />
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: "800", color: fg }}>{word}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** École choisie : son avis d'abord. Sinon (avis courant, prudent, personnalisé) : les quatre côte à côte. */
export default function SchoolViews({ f, title, bySetting, foundIn, more, onGotoSettings }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const close = () => setOpen(false);
  const drag = useDragDown(open, close);
  const id = f.id, v = SCHOOL_VIEWS[id];
  const mine = getSettings().school;
  return (
    <View style={{ gap: 6 }}>
      <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t(SHORT_TEXT.includes(id) ? `schools.short.${id}` : "schools.short")}</Muted>
      {v[mine] ? (
        <>
          <View style={[box(), { marginTop: 2 }]}><SchoolRow s={mine} view={v[mine]} mine first /></View>
          {/* Le réglage n'est rappelé que s'il s'écarte de l'avis affiché */}
          {f.decision !== v[mine][0] ? bySetting : null}
        </>
      ) : <><Tiles v={v} />{bySetting}{foundIn}</>}
      <Pressable testID={`schools-${id}`} onPress={() => { haptic.tap(); setOpen(true); }} hitSlop={6} accessibilityRole="button" style={({ pressed }) => ({ paddingVertical: 4, alignSelf: dir().rtl ? "flex-end" : "flex-start", opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: C.brand, fontWeight: "800", fontSize: 14.5 }}>{t(v[mine] ? "schools.see4" : "schools.refs")} ›</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} onPress={close} accessibilityRole="button" accessibilityLabel={t("sheet.back")} />
        <Animated.View {...drag.body} style={[{ maxHeight: "88%", backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, drag.style]}>
          <SheetHead drag={drag} title={title} onClose={close} size={19} pad={20} />
          <ScrollView {...drag.scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
            <SchoolTable v={v} />
            <View style={{ gap: 6 }}>{more}</View>
            {onGotoSettings ? <Btn title={t("schools.change")} onPress={() => { close(); onGotoSettings(); }} /> : null}
          </ScrollView>
        </Animated.View>
      </Modal>
    </View>
  );
}
