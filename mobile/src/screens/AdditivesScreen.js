// Guide des additifs : codes E (origine, halal selon vos réglages, risque santé) et ingrédients surveillés.
// Même présentation que la version web.
import React, { useMemo, useState } from "react";
import { View, FlatList, Pressable, ScrollView, Modal, Animated } from "react-native";
import { Text } from "../components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt, Muted } from "../components/ui";
import { useNavBar } from "../components/NavBar";
import { PageHead, SearchBox, Chip, ChipRow, Segmented } from "../components/Controls";
import { AdditiveRow, additiveRow } from "../components/Additives";
import { Pill2 } from "../components/SheetParts";
import { Glyph } from "../components/Art";
import { Collapse, Chevron } from "../components/Reveal";
import { haptic } from "../motion";
import { useDragDown, SheetHead } from "../components/DragDown";
import { C, R, SEV_COLORS, dir, lift } from "../theme";
import { t, tn, getLang } from "../i18n";
import { TEXT_RULES, TOPIC_OF, SEVERITY_OF, BEAUTY_RULES } from "../core";
import { getSettings, getHistory } from "../storage";
import DB from "../../../public/data/additives.json";

const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PAGE = 60;

// Ingrédients surveillés pour le halal (porc, alcool, gélatine…), selon vos réglages
function ingredientItems() {
  const topics = getSettings().topics;
  const level = (id, base) => (TOPIC_OF[id] ? SEVERITY_OF[topics[TOPIC_OF[id]]] : base);
  return [...TEXT_RULES.map((r) => ({ ...r, beauty: false })), ...BEAUTY_RULES.map((r) => ({ ...r, beauty: true }))].map((r) => ({
    key: (r.beauty ? "b" : "r") + r.id, name: t(`flag.${r.id}.label`), reason: t(`flag.${r.id}.reason`), level: level(r.id, r.severity), topic: TOPIC_OF[r.id], beauty: r.beauty,
  })).sort((a, b) => ({ haram: 0, mashbouh: 1, info: 2 }[a.level] - { haram: 0, mashbouh: 1, info: 2 }[b.level]));
}

function myCounts() {
  const m = new Map();
  for (const e of getHistory()) for (const tag of (e.p.raw && e.p.raw.additives_tags) || []) {
    const k = String(tag).replace(/^\w+:/, "").toLowerCase();
    m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}

export default function AdditivesScreen({ onGotoSettings }) {
  const insets = useSafeAreaInsets();
  const nav = useNavBar(t("add.title"));
  const [mode, setMode] = useState("codes");
  const [filter, setFilter] = useState("all");
  const [fn, setFn] = useState("");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [fnOpen, setFnOpen] = useState(false);
  const fnDrag = useDragDown(fnOpen, () => setFnOpen(false));
  const [ingrF, setIngrF] = useState("all");
  const lang = getLang();
  const rows = useMemo(() => {
    const mine = myCounts();
    return DB.items.map((it) => ({ ...additiveRow(it.e.toLowerCase()), mine: mine.get(it.e.toLowerCase()) || 0 })).filter((r) => r.it);
  }, [lang, getSettings().topics]);
  const FILTERS = {
    all: () => true,
    mine: (r) => r.mine > 0,
    halal: (r) => r.halal.level === "haram" || r.halal.level === "mashbouh",
    health: (r) => !!r.health.level,
    animal: (r) => r.origin === "animal" || r.origin === "animal_product" || r.origin === "maybe",
  };
  const fnCount = new Map();
  rows.forEach((r) => r.fns.forEach((k) => fnCount.set(k, (fnCount.get(k) || 0) + 1)));
  const fns = [...fnCount].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const nq = norm(q), qCode = nq.replace(/^e-?/, "");
  const list = rows.filter((r) => FILTERS[filter](r) && (!fn || r.fns.includes(fn)) &&
    (!nq || r.code === "e" + qCode || (r.code.startsWith("e" + qCode) && /^\d/.test(qCode)) || norm(r.name + " " + Object.values(r.it.n).join(" ")).includes(nq)));
  if (filter === "mine") list.sort((a, b) => b.mine - a.mine);

  const ingr = mode === "ingr" ? ingredientItems().filter((it) => !nq || norm(it.name + " " + it.reason).includes(nq)) : [];
  const topics = getSettings().topics;

  const header = (
    <View style={{ gap: 14, paddingBottom: 10 }}>
      <PageHead title={t("add.title")} sub={t("add.sub")} />
      <Segmented items={[["codes", t("add.mode_e")], ["ingr", t("add.mode_ingr")]]} value={mode} onChange={(m) => { setMode(m); setShown(PAGE); }} />
      <SearchBox value={q} onChangeText={(v) => { setQ(v); setShown(PAGE); }} placeholder={t("add.placeholder")} />
      {mode === "codes" ? (
        <View style={{ gap: 6 }}>
          <ChipRow>
            {Object.keys(FILTERS).filter((id) => id !== "mine" || rows.some((r) => r.mine)).map((id) => (
              <Chip key={id} text={t(`add.ef.${id}`)} n={rows.filter(FILTERS[id]).length} on={filter === id} onPress={() => { setFilter(id); setShown(PAGE); }} />
            ))}
          </ChipRow>
          {/* La fonction se choisit dans un menu, comme sur le site */}
          <Pressable onPress={() => setFnOpen(true)} accessibilityRole="button" accessibilityLabel={`${t("add.fn")} ${fn ? t(`fn.${fn}`) : t("add.fn_all")}`}
            style={({ pressed }) => [{ flexDirection: dir().row, alignItems: "center", gap: 8, height: 44, paddingHorizontal: 14, borderRadius: R.md, backgroundColor: pressed ? C.tint : C.surface }, lift()]}>
            <Text style={{ color: C.muted, fontSize: 14 }}>{t("add.fn")}</Text>
            <Text numberOfLines={1} style={{ flex: 1, color: C.fg, fontWeight: "700", fontSize: 14.5, textAlign: dir().ta }}>{fn ? t(`fn.${fn}`) : t("add.fn_all")}</Text>
            <View style={{ transform: [{ rotate: "90deg" }] }}><Glyph name="chev" size={16} color={C.muted} /></View>
          </Pressable>
          <Muted style={{ fontSize: 13.5, marginTop: 4 }}>{tn("add.count", list.length)}</Muted>
        </View>
      ) : null}
    </View>
  );

  const card = { backgroundColor: C.surface, paddingHorizontal: 14, ...lift() };
  const fnSheet = (
    <Modal visible={fnOpen} transparent animationType="slide" onRequestClose={() => setFnOpen(false)}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.35)" }} onPress={() => setFnOpen(false)} accessibilityRole="button" accessibilityLabel={t("sheet.back")} />
      <Animated.View {...fnDrag.body} style={[{ maxHeight: "70%", backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: insets.bottom + 10 }, fnDrag.style]}>
        <SheetHead drag={fnDrag} title={t("add.fn").replace(/\s*[:：]\s*$/, "")} onClose={() => setFnOpen(false)} size={18} pad={20} />
        <ScrollView {...fnDrag.scroll}>
          {["", ...fns].map((k) => (
            <Pressable key={k || "all"} onPress={() => { if (fnDrag.dragged()) return; haptic.tap(); setFn(k); setShown(PAGE); setFnOpen(false); }} accessibilityRole="radio" accessibilityState={{ checked: fn === k }}
              style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 10, paddingHorizontal: 20, paddingVertical: 13, backgroundColor: pressed ? C.tint : "transparent" })}>
              <Text style={{ flex: 1, fontSize: 15.5, fontWeight: fn === k ? "800" : "500", color: C.fg, textAlign: dir().ta }}>{k ? t(`fn.${k}`) : t("add.fn_all")}</Text>
              {k ? <Text style={{ color: C.muted, fontSize: 13 }}>{fnCount.get(k)}</Text> : null}
              {fn === k ? <Glyph name="check" size={18} color={C.brand} width={2.6} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </Animated.View>
    </Modal>
  );

  if (mode === "ingr") {
    // Comme sur le site : filtres par niveau, groupes repliés (ouverts par une recherche ou un filtre), lignes dépliables
    const all = ingredientItems();
    const filtered = ingr.filter((it) => ingrF === "all" || it.level === ingrF);
    const groups = [...new Set(filtered.map((it) => (it.beauty ? t("kind.beauty") : t("add.group_ingredients"))))];
    const forceOpen = !!nq || ingrF !== "all" || groups.length === 1;
    const sevPill = (lv, n) => <Pill2 key={lv} text={`${t(`sev.${lv}`)}${n != null ? ` · ${n}` : ""}`} colors={SEV_COLORS[lv] || SEV_COLORS.info} />;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView {...nav.scroll} style={{ backgroundColor: C.bg }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120, gap: 12 }}>
        {header}
        <ChipRow>
          {[["all", "add.f.all"], ["haram", "sev.haram"], ["mashbouh", "sev.mashbouh"], ["info", "sev.info"]].map(([id, key]) => (
            <Chip key={id} text={t(key)} n={id === "all" ? all.length : all.filter((i) => i.level === id).length} on={ingrF === id} onPress={() => setIngrF(id)} />
          ))}
        </ChipRow>
        {groups.length ? groups.map((g) => {
          const items = filtered.filter((it) => (it.beauty ? t("kind.beauty") : t("add.group_ingredients")) === g);
          const counts = ["haram", "mashbouh", "info"].map((lv) => [lv, items.filter((i) => i.level === lv).length]).filter(([, n]) => n);
          return (
            <View key={g + forceOpen} style={[{ backgroundColor: C.surface, borderRadius: R.lg, overflow: "hidden" }, lift()]}>
              <Collapse initial={forceOpen} head={(open) => (
                <View style={{ flexDirection: dir().row, alignItems: "center", gap: 10, padding: 14 }}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Txt style={{ fontWeight: "800", fontSize: 16 }}>{g}</Txt>
                    <View style={{ flexDirection: dir().row, flexWrap: "wrap", gap: 6 }}>{counts.map(([lv, n]) => sevPill(lv, n))}</View>
                  </View>
                  <Chevron open={open} />
                </View>
              )}>
                {items.map((it) => (
                  <View key={it.key} style={{ borderTopWidth: 0.5, borderTopColor: C.line, paddingHorizontal: 14 }}>
                    <Collapse head={(open) => (
                      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 10, paddingVertical: 12 }}>
                        <Txt style={{ flex: 1, fontWeight: "700", fontSize: 15 }}>{it.name}</Txt>
                        {sevPill(it.level)}
                        <Chevron open={open} />
                      </View>
                    )}>
                      <View style={{ gap: 6, paddingBottom: 12 }}>
                        <Muted style={{ fontSize: 14, lineHeight: 20 }}>{it.reason}</Muted>
                        {it.topic ? (
                          <Text style={{ fontSize: 13, color: C.muted, textAlign: dir().ta }}>
                            {t("add.your_setting", { d: t(`decision.${topics[it.topic]}`).toLowerCase() })} · <Text onPress={onGotoSettings} style={{ color: C.brand, fontWeight: "700", textDecorationLine: "underline" }}>{t("detail.change_setting")}</Text>
                          </Text>
                        ) : null}
                      </View>
                    </Collapse>
                  </View>
                ))}
              </Collapse>
            </View>
          );
        }) : <View style={{ alignItems: "center", gap: 6, paddingVertical: 30 }}><Text style={{ fontWeight: "800", fontSize: 17, color: C.fg }}>{t("add.empty.t")}</Text><Muted style={{ textAlign: "center" }}>{t("add.empty_halal")}</Muted></View>}
      </ScrollView>
      {nav.bar}
      </View>
    );
  }
  const data = list.slice(0, shown);
  return (
    <>
    {fnSheet}
    <View style={{ flex: 1, backgroundColor: C.bg }}>
    <FlatList {...nav.scroll} data={data} keyExtractor={(r) => r.code} ListHeaderComponent={header} initialNumToRender={20} windowSize={9}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 120 }}
      style={{ backgroundColor: C.bg }} keyboardShouldPersistTaps="handled"
      renderItem={({ item: r, index }) => (
        <View style={[card, index === 0 ? { borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg, paddingTop: 2 } : null, index === data.length - 1 ? { borderBottomLeftRadius: R.lg, borderBottomRightRadius: R.lg, paddingBottom: 2 } : null]}>
          <AdditiveRow r={r} first={index === 0} onGotoSettings={onGotoSettings} />
        </View>
      )}
      ListEmptyComponent={<View style={{ alignItems: "center", gap: 6, paddingVertical: 30 }}><Text style={{ fontWeight: "800", fontSize: 17, color: C.fg }}>{t("add.empty.t")}</Text><Muted style={{ textAlign: "center" }}>{t("add.e_none")}</Muted></View>}
      ListFooterComponent={list.length > shown ? (
        <Pressable onPress={() => setShown(shown + PAGE)} accessibilityRole="button" style={{ marginTop: 14, paddingVertical: 14, borderRadius: R.md, backgroundColor: C.tint2, alignItems: "center" }}>
          <Text style={{ fontWeight: "700", color: C.fg }}>{t("add.more", { n: list.length - shown })}</Text>
        </Pressable>
      ) : list.length ? <Muted style={{ fontSize: 12.5, marginTop: 14, textAlign: "center" }}>{t("add.e_source")}</Muted> : null}
    />
    {nav.bar}
    </View>
    </>
  );
}
