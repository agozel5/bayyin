// Avis des quatre écoles sur un ingrédient débattu : l'école de l'utilisateur dans la fiche, les quatre dans un panneau.
import React, { useState } from "react";
import { View, Pressable, Modal, ScrollView, Animated, Linking, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { Txt, Muted, Btn } from "./ui";
import { C, R, SEV_COLORS, dir } from "../theme";
import { t } from "../i18n";
import { getSettings } from "../storage";
import { haptic } from "../motion";
import { useDragDown, SheetHead } from "./DragDown";
import { SCHOOL_VIEWS, SCHOOL_VIEWS_LIVE, FOUR_SCHOOLS, refText } from "../../../public/lib/schools.js";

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

export default function SchoolViews({ id, title, onGotoSettings }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const close = () => setOpen(false);
  const drag = useDragDown(open, close);
  const v = SCHOOL_VIEWS[id];
  // Caché aux utilisateurs tant que les avis ne sont pas relus ; visible dans l'aperçu web, qui n'est pas distribué
  if (!v || !(SCHOOL_VIEWS_LIVE || Platform.OS === "web")) return null;
  const mine = getSettings().school;
  const ar = ["ar", "ur"].includes(getSettings().lang);
  const src = { kuwait: t("schools.kuwait"), dar: ar ? "دار الإفتاء المصرية" : "Dar al-Ifta", dorar: ar ? "الدرر السنية" : "Dorar" }[v.compare.src];
  return (
    <View style={{ gap: 4 }}>
      {v[mine] ? <View style={[box(), { marginTop: 4 }]}><SchoolRow s={mine} view={v[mine]} mine first /></View> : null}
      <Pressable testID={`schools-${id}`} onPress={() => { haptic.tap(); setOpen(true); }} hitSlop={6} accessibilityRole="button" style={({ pressed }) => ({ paddingVertical: 8, alignSelf: dir().rtl ? "flex-end" : "flex-start", opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: C.brand, fontWeight: "800", fontSize: 14.5 }}>{t("schools.see4")} {dir().rtl ? "‹" : "›"}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={close}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} onPress={close} accessibilityRole="button" accessibilityLabel={t("sheet.back")} />
        <Animated.View {...drag.body} style={[{ maxHeight: "88%", backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, drag.style]}>
          <SheetHead drag={drag} title={title} onClose={close} size={19} pad={20} />
          <ScrollView {...drag.scroll} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 20, gap: 12 }}>
            <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t("schools.lead")}</Muted>
            {v.about ? <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t(`schools.about.${v.about}`)}</Muted> : null}
            <View style={box()}>{FOUR_SCHOOLS.map((s, i) => <SchoolRow key={s} s={s} view={v[s]} mine={s === mine} first={!i} />)}</View>
            <Muted style={{ fontSize: 13, lineHeight: 19 }}>
              {t("schools.compare")} :{" "}
              <Text onPress={() => Linking.openURL(v.compare.url).catch(() => {})} accessibilityRole="link" style={{ color: C.brand, textDecorationLine: "underline" }}>{[src, v.compare.p].filter(Boolean).join(ar ? "، " : ", ")}</Text>
            </Muted>
            {onGotoSettings ? <Btn title={t("schools.change")} onPress={() => { close(); onGotoSettings(); }} /> : null}
          </ScrollView>
        </Animated.View>
      </Modal>
    </View>
  );
}
