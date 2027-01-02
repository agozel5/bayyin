// Fiche produit : verdict halal, note santé, additifs, alternatives… (même contenu que la version web)
import { useLocked, LockDot } from "./PremiumLock";
import { Img, prefetchImages } from "./Img";
import { Burst } from "./Fx";
import React, { useEffect, useRef, useState } from "react";
import { View, ScrollView, Pressable, Linking, Share, Animated, Easing, Platform } from "react-native";
import { Text } from "./Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Icon from "./Icon";
import { Txt, H2, Muted, Label, Row, Btn, Pill, Message, Skeleton, FadeIn } from "./ui";
import { haptic, announce, ms } from "../motion";
import Svg, { Defs, LinearGradient, Stop, Rect } from "react-native-svg";
import EmptyState from "./Empty";
import { isDark, C, R, ALERT_COLORS, RISK_COLORS, GRADE_COLORS, LEVEL_COLORS, NOVA_COLORS, dir, lift } from "../theme";
import { t, tn } from "../i18n";
import { SOURCE_BY_ID, RISK_SOURCES, isMedicineCode } from "../core";
import { fetchProduct, fetchAlternatives } from "../api";
import { getSettings, getEntry, addToHistory, toggleFav, subscribe, getHistory, halalOn } from "../storage";
import { verdictOf, nameOf, scoreOf, S, isBarcode, noteText, fmt, errorText, kindOf, profileOf, healthTag } from "../view";
import { Top as Top2, VerdictHero, Confidence, SheetTabs, Chain, Reader, CertCard, Disclaimer, Panel, FlagCard as FlagCard2 } from "./SheetParts";
import { Glyph, Art, Tile } from "./Art";
import { ProductCard, Thumb } from "./Cards";
import { I } from "../../../public/lib/icons.js";
import { CompositionAdditives } from "./Additives";
import PlanetSection from "./Planet";
import RecipeBox from "./RecipeBox";
import { previewOf } from "../preview";
import { getShopList } from "../shoplist";
import RecallBox from "./Recall";
import { RevealProvider, useRevealRoot, Reveal, useGrow, Chevron, Collapse } from "./Reveal";
import { AskBrand, OffPhoto, Twins, Contribute, ingredientsPhoto } from "./SheetExtras";
import { mailto } from "../config";
import LetterScale from "./LetterScale";
import ShareCard, { shareUrl, shareCardImage } from "./ShareCard";
import { countScan } from "../review";
import CosmeticSection, { CosmeticIngredients } from "./Cosmetic";
import { NUT_ART, ALLERGEN_ART } from "../../../public/lib/rank-art.js";

const open = (url) => Linking.openURL(url).catch(() => {});

// ---------------------------------------------------------------------------
// Petits éléments
// ---------------------------------------------------------------------------
function Section({ title, sub, children }) {
  // Titre jamais coupé : un sous-titre long passe en dessous du titre
  const below = sub && sub.length > 22;
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: "space-between", alignItems: below ? "flex-start" : "center", flexWrap: below ? "wrap" : "nowrap" }}>
        <H2 style={{ flexShrink: 0 }}>{title}</H2>
        {sub ? <Muted style={{ fontSize: 13, flexShrink: 1, textAlign: below ? dir().ta : "auto", width: below ? "100%" : undefined, marginTop: below ? -6 : 0 }}>{sub}</Muted> : null}
      </Row>
      {children}
    </View>
  );
}

function SourceLine({ ids }) {
  const list = (ids || []).map((id) => SOURCE_BY_ID[id]).filter(Boolean);
  if (!list.length) return null;
  return (
    <Txt style={{ fontSize: 13, lineHeight: 19, color: C.muted }}>
      {t("detail.source")} :{" "}
      {list.map((src, i) => (
        <Text key={src.id} onPress={() => open(src.url)} style={{ color: C.brand, textDecorationLine: "underline" }}>
          {src.name}
          {i < list.length - 1 ? ", " : ""}
        </Text>
      ))}
    </Txt>
  );
}

function Expand({ head, children, initial = false }) {
  const [on, setOn] = useState(initial);
  return (
    <View style={{ backgroundColor: C.tint, borderRadius: R.md, overflow: "hidden" }}>
      <Pressable
        onPress={() => {
          haptic.tap();
          setOn(!on);
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded: on }}
        style={{ flexDirection: dir().row, alignItems: "center", gap: 10, padding: 14 }}
      >
        <View style={{ flex: 1 }}>{head}</View>
        <Chevron open={on} color={C.muted} />
      </Pressable>
      {on ? <FadeIn distance={-6} style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 6 }}>{children}</FadeIn> : null}
    </View>
  );
}




// Alerte personnelle (allergies, régime) en haut de la fiche
function ProfileAlert({ p, onGotoProfile }) {
  const r = profileOf(p);
  if (!r.alert) return null;
  const [fg, bg] = ALERT_COLORS[r.alert];
  const label = (tags) => tags.map((a) => t(`allergen.${a}`)).join(", ");
  const linesOf = (x) => [
    x.contains.length ? t("alert.contains", { list: label(x.contains) }) : null,
    x.diet ? t(`alert.${x.diet.id}.${x.diet.level}`) : null,
    x.traces.length ? t("alert.traces", { list: label(x.traces) }) : null,
  ].filter(Boolean);
  // Famille : chaque ligne dit qui est concerné
  const lines = r.people ? r.people.flatMap((x) => linesOf(x).map((l) => `${x.name || t("family.me")} : ${l}`)) : linesOf(r);
  const all = r.people ? r.people.flatMap((x) => [...x.contains, ...x.traces]) : [...r.contains, ...r.traces];
  const arts = all.filter((a, i, l) => ALLERGEN_ART[a] && l.indexOf(a) === i).slice(0, 5);
  return (
    <View accessible accessibilityRole="alert" accessibilityLabel={`${t(`alert.${r.alert}`)}. ${lines.join(". ")}`}
      style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: "hidden", borderWidth: 1, borderColor: fg + "55" }, lift()]}>
      <View style={{ backgroundColor: bg, padding: 14, gap: 10 }}>
        <Row gap={12}>
          <Tile color={fg} paths={I.alert} size={40} />
          <Txt style={{ color: fg, fontWeight: "800", fontSize: 17, flex: 1, lineHeight: 22 }}>{t(`alert.${r.alert}`)}</Txt>
          {arts.length ? (
            <View style={{ flexDirection: dir().row }}>
              {arts.map((a, i) => (
                <View key={a} style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: C.surface, borderWidth: 2, borderColor: bg, alignItems: "center", justifyContent: "center", marginStart: i ? -10 : 0 }}>
                  <Art xml={ALLERGEN_ART[a]} size={24} />
                </View>
              ))}
            </View>
          ) : null}
        </Row>
        {lines.map((l) => <Txt key={l} style={{ color: C.fg, fontWeight: "700", fontSize: 15.5, lineHeight: 21 }}>{l}</Txt>)}
      </View>
      <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4, gap: 2 }}>
        <Muted style={{ fontSize: 13, lineHeight: 18 }}>{t("alert.note")}</Muted>
        <Pressable onPress={onGotoProfile} accessibilityRole="link" style={{ flexDirection: dir().row, alignItems: "center", gap: 4, paddingVertical: 8 }}>
          <Text style={{ color: fg, fontWeight: "800", fontSize: 14.5 }}>{t("alert.edit")}</Text>
          <Glyph name="chev" size={15} color={fg} width={2.4} />
        </Pressable>
      </View>
    </View>
  );
}

function MedicineSection({ p }) {
  return (
    <Section title={t("kind.medicine")}>
      <Txt>{t(p.composition ? "detail.med_lead_comp" : p.medSrc === "ES" ? "detail.med_lead_form" : "detail.med_lead")}</Txt>
      <View style={{ backgroundColor: C.tint, borderRadius: R.md, padding: 14, gap: 8 }}>
        {p.medSrc === "US" ? null : (
          <Row style={{ justifyContent: "space-between" }}>
            <Muted>{t("detail.med_form")}</Muted>
            <Txt style={{ fontWeight: "700", flexShrink: 1 }}>{p.form || "—"}</Txt>
          </Row>
        )}
        {p.brand ? (
          <Row style={{ justifyContent: "space-between" }}>
            <Muted>{t("detail.med_holder")}</Muted>
            <Txt style={{ fontWeight: "700", flexShrink: 1 }}>{p.brand}</Txt>
          </Row>
        ) : null}
      </View>
      {p.composition || p.ingredients ? (
        <View style={{ gap: 4 }}>
          <Muted style={{ fontSize: 13, fontWeight: "700" }}>{t(p.composition ? "detail.med_comp" : "detail.med_list")}</Muted>
          <Txt style={{ fontSize: 14.5, lineHeight: 21 }}>{p.composition || p.ingredients}</Txt>
        </View>
      ) : null}
      <Row gap={10} style={{ alignItems: "flex-start" }}>
        <Icon name="bulb" size={20} color={C.brand} />
        <Txt style={{ flex: 1 }}>{t("detail.med_ask")}</Txt>
      </Row>
      <Muted style={{ fontSize: 13 }}>{p.medSrc && p.medSrc !== "FR" ? t("detail.med_source_x", { s: p.medSource }) : t("detail.med_source")}</Muted>
    </Section>
  );
}



// Jauge tricolore avec repère du produit (comme la version web)
function Gauge({ n }) {
  const ref = useRef(null);
  const grow = useGrow(ref);
  if (!n.t) return null;
  const [a, b] = n.t;
  const top = Math.max(n.kind === "neg" ? b * 1.6 : b * 1.5, n.value * 1.05);
  const pct = (x) => Math.max(0, Math.min(100, (x / top) * 100));
  const segs = n.kind === "neg" ? ["#3FB46B", "#F0A23A", "#E2533F"] : ["#B9DFC6", "#3FB46B", "#1E8A4C"];
  const r = (x) => fmt(x < 10 ? Math.round(x * 10) / 10 : Math.round(x));
  const w = [pct(a), pct(b) - pct(a), 100 - pct(b)];
  return (
    <View ref={ref} collapsable={false} style={{ marginStart: 52, marginTop: 4, direction: "ltr" }} accessible accessibilityLabel={`${fmt(n.value)} ${n.unit} · ${r(a)} / ${r(b)}`}>
      <View style={{ height: 14, justifyContent: "flex-end" }}>
        {/* le curseur glisse jusqu'à la valeur quand la jauge arrive à l'écran */}
        <Animated.View style={{ position: "absolute", left: grow.interpolate({ inputRange: [0, 1], outputRange: ["0%", `${pct(n.value)}%`] }), marginLeft: -6, top: 0, width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8,
          borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: C.fg }} />
      </View>
      <View style={{ flexDirection: "row", height: 7, gap: 2, marginTop: 2 }}>
        {segs.map((c, i) => <Animated.View key={i} style={{ width: `${w[i]}%`, backgroundColor: c, borderRadius: 4, opacity: grow.interpolate({ inputRange: [0, 0.4 + i * 0.2, 1], outputRange: [0.25, 1, 1], extrapolate: "clamp" }) }} />)}
      </View>
      <View style={{ height: 18, marginTop: 3 }}>
        {[[0, "0"], [pct(a), r(a)], [pct(b), r(b)], [100, r(top)]].map(([x, l], i) => (
          <Text key={i} style={{ position: "absolute", left: `${x}%`, transform: [{ translateX: i === 0 ? 0 : i === 3 ? -24 : -10 }], fontSize: 11.5, color: C.muted, fontVariant: ["tabular-nums"] }}>{l}</Text>
        ))}
      </View>
    </View>
  );
}

function NutRow({ n }) {
  const textKey = n.id === "fiber" && n.value >= 6 ? "excellent" : n.level;
  const color = LEVEL_COLORS[n.level] || C.muted;
  const head = (open) => (
    <Row gap={12}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.artBg, alignItems: "center", justifyContent: "center" }}>
        {NUT_ART[n.id] ? <Art xml={NUT_ART[n.id]} size={30} /> : <Icon name={n.id} size={20} color={C.fg} />}
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontWeight: "700" }}>{t(`nut.${n.id}`)}</Txt>
        <Muted style={{ fontSize: 13, lineHeight: 18 }}>{t(`nut.${n.id}.${textKey}`)}</Muted>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={{ fontWeight: "800", color: C.fg, fontSize: 15.5 }}>{fmt(n.value)} {n.unit}</Text>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        {n.t ? <Chevron open={open} /> : null}
      </View>
    </Row>
  );
  return (
    <Reveal style={{ paddingVertical: 12, borderBottomWidth: 0.5, borderBottomColor: C.line }}>
      {n.t ? <Collapse initial head={head}><View style={{ paddingTop: 6 }}><Gauge n={n} /></View></Collapse> : head(false)}
    </Reveal>
  );
}

function AdditivesRow({ count }) {
  const bad = count > 0;
  return (
    <Row gap={12} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: C.artBg, alignItems: "center", justifyContent: "center" }}>
        <Art xml={NUT_ART.additives} size={30} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt style={{ fontWeight: "700" }}>{t("detail.additives")}</Txt>
        <Muted style={{ fontSize: 13, lineHeight: 18 }}>{bad ? tn("detail.additives_risky", count) : t("detail.additives_none")}</Muted>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        {bad ? <Text style={{ fontWeight: "700", color: C.fg }}>{count}</Text> : null}
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: bad ? LEVEL_COLORS.eleve : LEVEL_COLORS.bon }} />
      </View>
    </Row>
  );
}

function HealthSection({ p }) {
  const h = p.health;
  if (!h || h.cosmetic) return null; // cosmétiques : note des ingrédients (portage à venir)
  const s = h.score;
  const risky = h.additives.length;
  const addUnknown = !!(s && s.parts && s.parts.additivesKnown === false && !risky); // pas de liste d'ingrédients
  const neg = h.nutrition.negatives;
  const pos = h.nutrition.positives;
  const hasNut = neg.length || pos.length;
  const bits = s ? [t("hsum.ns", { g: s.nutriscore.toUpperCase() }), ...(h.nova && h.nova.group ? [t(`hsum.nova${h.nova.group}`)] : []),
    risky ? tn("hsum.add", risky) : addUnknown ? t("hsum.add_unknown") : t("hsum.add0"), ...(h.organic ? [t("hsum.bio")] : [])] : [];
  const lead = s ? <Txt><Text style={{ fontWeight: "800" }}>{t(`grade.${s.grade}`)}</Text> : {bits.join(", ")}.</Txt> : <Txt>{t("detail.health_none")}</Txt>;
  const parts = s ? [["nutrition", 55, "#1E8F4E"], ["additives", 25, "#3F79B5"], ["nova", 10, "#E0912A"], ["bio", 10, isDark() ? "#A68BEB" : "#7B5BC9"]] : [];
  return (
    <Section title={t("detail.health")} sub={t("detail.per", { u: t(h.nutrition.drink ? "unit.100ml" : "unit.100g") })}>
      {lead}
      {s ? (
        <Reveal style={{ gap: 8, direction: "ltr" }}>
          <View style={{ flexDirection: "row", gap: 4, height: 8 }}>
            {parts.map(([id, max, c]) => (
              <View key={id} style={{ flex: max, backgroundColor: C.tint2, borderRadius: 4, overflow: "hidden" }}>
                <View style={{ width: `${(s.parts[id] / max) * 100}%`, height: "100%", backgroundColor: c }} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: dir().row, flexWrap: "wrap", columnGap: 14, rowGap: 4 }}>
            {parts.map(([id, max, c]) => (
              <Row key={id} gap={5}><View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} /><Text style={{ fontSize: 12.5, color: C.muted }}>{t(`bd.${id}`)} <Text style={{ color: C.fg, fontWeight: "800" }}>{s.parts[id]}</Text>/{max}</Text></Row>
            ))}
          </View>
        </Reveal>
      ) : null}
      {s && s.nutriscore && "abcde".includes(s.nutriscore) ? (
        <Reveal style={{ gap: 6 }}>
          <Txt style={{ fontWeight: "800", fontSize: 15 }}>Nutri-Score</Txt>
          <LetterScale label={`Nutri-Score ${s.nutriscore.toUpperCase()}`} value={s.nutriscore}
            items={[["a", "#038141"], ["b", "#85BB2F"], ["c", "#F6B800"], ["d", "#EE8100"], ["e", "#E63E11"]].map(([l, c]) => [l, l.toUpperCase(), c])} />
        </Reveal>
      ) : null}
      {neg.length || risky ? (
        <View>
          <Label style={{ marginTop: 6 }}>{t("detail.defects")}</Label>
          {neg.map((n) => <NutRow key={n.id} n={n} />)}
          {risky ? <AdditivesRow count={risky} /> : null}
        </View>
      ) : null}
      {addUnknown ? <Muted style={{ fontSize: 14 }}>{t("detail.additives_unchecked")}</Muted> : null}
      {pos.length || (!risky && !addUnknown) ? (
        <View>
          <Label style={{ marginTop: 6 }}>{t("detail.qualities")}</Label>
          {pos.map((n) => <NutRow key={n.id} n={n} />)}
          {!risky && !addUnknown ? <AdditivesRow count={0} /> : null}
        </View>
      ) : null}
      {!hasNut ? <Muted>{t("detail.nut_missing")}</Muted> : null}
      {s || hasNut ? <SourceLine ids={["nutriscore", "fsa"]} /> : null}
    </Section>
  );
}

function WatchSection({ p }) {
  const h = p.health;
  if (!h || !h.additives.length) return null;
  return (
    <Section title={t("detail.watch")} sub={String(h.additives.length)}>
      {h.additives.map((a) => (
        <Expand
          key={a.code}
          head={
            <Row style={{ justifyContent: "space-between" }}>
              <Txt style={{ fontWeight: "700", flex: 1 }}>{a.code} · {t(`addname.${a.code.toLowerCase()}`)}</Txt>
              <Pill text={t(`risk.${a.level}`)} colors={RISK_COLORS[a.level]} />
            </Row>
          }
        >
          <Muted>{t(`risk.reason.${a.key}`)}</Muted>
          <SourceLine ids={RISK_SOURCES[a.key]} />
        </Expand>
      ))}
    </Section>
  );
}


function AlternativesSection({ p, onOpen }) {
  const [state, setState] = useState({ loading: true, list: [], best: false, error: false });
  useEffect(() => {
    let alive = true;
    setState({ loading: true, list: [], best: false, error: false });
    let fast = null;
    const pics = (list) => prefetchImages(list.map((a) => a.image)); // photos téléchargées pendant l'affichage
    fetchAlternatives(p, (list) => { fast = list; pics(list); alive && setState({ loading: false, list, best: !!list.best, error: false }); })
      .then((list) => { pics(list); return alive && (list.length || !fast) && setState({ loading: false, list, best: !!list.best, error: false }); })
      .catch(() => alive && !fast && setState({ loading: false, list: [], best: false, error: true }));
    return () => { alive = false; };
  }, [p.code]);
  // Rien à proposer : pas de section vide
  if (!state.loading && (state.error || (!state.list.length && !state.best))) return null;
  return (
    <Panel><Section title={t("detail.alternatives")} sub={t("detail.alt_sub")}>
      {state.loading ? (
        <View style={{ flexDirection: dir().row, gap: 12 }}>{[0, 1].map((i) => <Skeleton key={i} width={190} height={150} radius={18} />)}</View>
      ) : state.list.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4, gap: 12, flexDirection: dir().row }}>
          {state.list.map((a) => <ProductCard key={a.code} p={a} width={190} onPress={() => onOpen(a.code, { product: a })} />)}
        </ScrollView>
      ) : (
        <Row gap={10}><Glyph name="check" size={18} color={C.brand} width={2.6} /><Txt style={{ flex: 1, fontWeight: "700" }}>{t("detail.alt_best")}</Txt></Row>
      )}
    </Section></Panel>
  );
}


function ExtraSections({ p }) {
  const h = p.health;
  if (!h || p.local || h.cosmetic) return null;
  const tags = h.allergenTags || [];
  const labels = tags.length ? tags.map((a) => t(`allergen.${a}`)) : h.allergens || [];
  return (
    <>
      <Section title={t("detail.allergens")}>
        {labels.length ? (
          <Row gap={8} style={{ flexWrap: "wrap" }}>
            {labels.map((a) => (
              <View key={a} style={{ backgroundColor: C.tint, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 }}>
                <Text style={{ fontWeight: "700", color: C.fg }}>{a}</Text>
              </View>
            ))}
          </Row>
        ) : (
          <Muted>{t("detail.allergens_none")}</Muted>
        )}
      </Section>
      {h.nova ? (
        <Section title={t("detail.nova")} sub={t("detail.nova_sub")}>
          <NovaScale group={h.nova.group} />
          <Row gap={14} style={{ alignItems: "center" }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: NOVA_COLORS[h.nova.group], alignItems: "center", justifyContent: "center" }}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: 22 }}>{h.nova.group}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Txt style={{ fontWeight: "800" }}>{t(`nova.${h.nova.group}.t`)}</Txt>
              <Muted>{t(`nova.${h.nova.group}.p`)}</Muted>
            </View>
          </Row>
        </Section>
      ) : null}
    </>
  );
}

// Échelle NOVA 1 à 4 : le groupe du produit ressort, avec un repère au-dessus (comme sur le web)
function NovaScale({ group }) {
  const ref = useRef(null);
  const v = useGrow(ref, { duration: 600, delay: 100 });
  return (
    <View ref={ref} collapsable={false} style={{ gap: 4, direction: "ltr", paddingTop: 4 }}>
      <View style={{ flexDirection: "row", height: 12 }}>
        {[1, 2, 3, 4].map((n) => (
          <View key={n} style={{ flex: 1, alignItems: "center" }}>
            {n === group ? <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }], width: 0, height: 0, borderLeftWidth: 7, borderRightWidth: 7, borderTopWidth: 9, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: C.fg }} /> : null}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
        {[1, 2, 3, 4].map((n) => {
          const on = n === group;
          return (
            <Animated.View key={n} style={{ flex: 1, height: on ? 34 : 24, borderRadius: on ? 9 : 99, alignItems: "center", justifyContent: "center", backgroundColor: NOVA_COLORS[n], opacity: on ? 1 : 0.38,
              transform: on ? [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] : [],
              shadowColor: NOVA_COLORS[n], shadowOpacity: on ? 0.6 : 0, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: on ? 4 : 0 }}>
              <Text style={{ color: "#fff", fontWeight: "800", fontSize: on ? 17 : 13, opacity: on ? 1 : 0.8 }}>{n}</Text>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

// Signaler une erreur : une carte visible, pas un lien perdu en bas de fiche
function ReportCard({ url }) {
  return (
    <Panel>
      <Row gap={12} style={{ alignItems: "center" }}>
        <Tile color="#E0423A" paths='<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>' size={38} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontWeight: "800", fontSize: 15.5 }}>{t("detail.report_t")}</Txt>
          <Muted style={{ fontSize: 13, lineHeight: 18 }}>{t("detail.report_p")}</Muted>
        </View>
      </Row>
      <Btn title={t("detail.report_btn")} kind="soft" onPress={() => open(url)} />
    </Panel>
  );
}

function LinkRow({ text, url, muted = false }) {
  return (
    <Pressable onPress={() => open(url)} accessibilityRole="link" style={{ paddingVertical: 8 }}>
      <Txt style={{ color: muted ? C.muted : C.brand, fontWeight: "700", fontSize: muted ? 14 : 16 }}>{text}</Txt>
    </Pressable>
  );
}

// Onglet ouvert, gardé d'un produit à l'autre (comme la version web)
// Contenu de la fiche en blocs (fonction simple, sans état : l'onglet ouvert est gardé par la fiche)
function productBlocks({ p, scanned, onOpen, onGotoSettings, onGotoProfile, onOcr, onCompare, onHeroEnd, onTabChange, tab, setTab }) {
  const v = verdictOf(p);
  const kind = kindOf(p);
  const food = kind === "food";
  const s = scoreOf(p);
  const st = getSettings();
  // Signaler une erreur : par e-mail (masqué tant qu'aucune adresse de contact n'est réglée)
  const rv = { name: nameOf(p), code: p.code, status: S(v.status, "label"), school: t(`school.${st.school}`), url: p.offUrl || "" };
  const report = isBarcode(p.code) ? mailto(t("report.title", rv), t("report.body", rv)) : null;
  const notes = [...(p.local ? [t(p.raw && p.raw.ocr_from === "off" ? "offocr.note" : "detail.local")] : []), ...v.notes.map(noteText)];
  const halal = (
    <Panel>
      <Chain p={p} v={v} />
      <CertCard v={v} p={p} />
      {notes.map((n, i) => <Muted key={i}>{n}</Muted>)}
      <Reader p={p} v={v} onGotoSettings={onGotoSettings} />
      {v.flags.length ? <View style={{ gap: 10 }}>{v.flags.map((f, i) => <FlagCard2 key={f.id + i} f={f} onGotoSettings={onGotoSettings} />)}</View> : null}
      <AskBrand p={p} v={v} />
      <OffPhoto p={p} v={v} onOcr={onOcr} />
      {v.status === "inconnu" && isBarcode(p.code) && food ? <Btn title={t("detail.photo_ingredients")} icon="doc" kind={ingredientsPhoto(p) ? "soft" : "primary"} onPress={() => onOcr(p.code)} /> : null}
      <Twins p={p} onOpen={onOpen} />
      <Contribute p={p} />
      <Disclaimer />
    </Panel>
  );
  const health = food ? (
    <View style={{ gap: 14 }}>
      <Panel><HealthSection p={p} /></Panel>
      <WatchSection p={p} />
      <Panel><ExtraSections p={p} /></Panel>
    </View>
  ) : kind === "medicine" ? <Panel><MedicineSection p={p} /></Panel> : kind === "beauty" ? <Panel><CosmeticSection p={p} /></Panel> : null;
  const compo = (
    <View style={{ gap: 14 }}>
      {food ? <Panel><CompositionAdditives p={p} onGotoSettings={onGotoSettings} /></Panel> : null}
      {kind === "beauty" ? <Panel><CosmeticIngredients p={p} /></Panel> : null}
      {p.ingredients && !food && kind !== "beauty" ? <Panel><Section title={t("detail.ingredients")}><Muted>{p.ingredients.replace(/_/g, "")}</Muted></Section></Panel> : null}
    </View>
  );
  const hOn = halalOn(); // désactivé = mode santé : ni verdict ni onglet halal
  const tabs = [
    hOn ? { id: "halal", label: t("detail.halal"), mark: <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: VERDICT_DOT(v.status) }} />, el: halal } : null,
    health ? { id: "health", label: t(food ? "detail.health" : kind === "beauty" ? "detail.cosmetic_tab" : "kind.medicine"), mark: s ? <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 99, backgroundColor: GRADE_COLORS[s.grade] }}><Text style={{ color: "#fff", fontSize: 12, fontWeight: "800" }}>{s.score}</Text></View> : null, el: health } : null,
    food || (kind === "beauty" && p.ingredients) ? { id: "compo", label: t("detail.compo_tab"), mark: null, el: compo } : null,
    // Environnement : chargé à l'ouverture de l'onglet (aliments d'Open Food Facts seulement)
    food && !p.local && isBarcode(p.code) ? { id: "planet", label: t("env.tab"), mark: null, el: <Panel><PlanetSection p={p} /></Panel> } : null,
  ].filter(Boolean);
  const cur = tabs.some((x) => x.id === tab) ? tab : hOn ? "halal" : (tabs[0] || {}).id;
  // Les onglets restent collés en haut quand on fait défiler (comme la version web) :
  // la fiche est rendue en blocs séparés, directement dans la liste qui défile.
  return [
    <View key="head" style={{ gap: 14, paddingBottom: 14 }} onLayout={(e) => onHeroEnd && onHeroEnd(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
      <FadeIn><Top2 p={p} /></FadeIn>
      <FadeIn delay={40}><ProfileAlert p={p} onGotoProfile={onGotoProfile} /></FadeIn>
      <RecallBox p={p} />
      {isBarcode(p.code) ? <RecipeBox code={p.code} where="top" /> : null}
      <FadeIn delay={60}>{hOn ? <VerdictHero p={p} v={v} scanned={scanned} /> : <HealthHero p={p} />}</FadeIn>
      {isBarcode(p.code) ? <RecipeBox code={p.code} where="below" /> : null}
    </View>,
    <View key="tabs" style={{ backgroundColor: C.bg, paddingBottom: 12, paddingTop: 2 }}>
      <SheetTabs tabs={tabs} cur={cur} onTab={(x) => { setTab(x); onTabChange && onTabChange(); }} />
    </View>,
    <View key="body" style={{ gap: 14 }}>
      {cur ? <FadeIn key={cur} distance={6}>{tabs.find((x) => x.id === cur).el}</FadeIn> : <Panel><Disclaimer /></Panel>}
      {!p.local && food ? <AlternativesSection p={p} onOpen={onOpen} /> : null}
      {report ? <ReportCard url={report} /> : null}
      <Panel gap={6}>
        {p.local ? (
          isBarcode(p.code) ? <LinkRow text={t("msg.add_off")} url={`https://world.openfoodfacts.org/cgi/product.pl?type=add&code=${p.code}`} /> : null
        ) : p.offUrl ? (
          <LinkRow text={t(kind === "medicine" || /dailymed/.test(p.offUrl) ? "detail.med_link" : kind === "beauty" ? "detail.obf_link" : "detail.off_link")} url={p.offUrl} />
        ) : null}
      </Panel>
    </View>,
  ];
}
// Mode santé : carte en tête de fiche à la couleur de la note (à la place du verdict halal)
function HealthHero({ p }) {
  const kind = kindOf(p);
  const s = scoreOf(p);
  const med = kind === "medicine";
  const h = med ? { color: "#5B6B8C", label: t("kind.medicine") } : healthTag(p);
  // Cosmétiques (dentifrice, gel douche…) : nombre d'ingrédients à surveiller ; aliments : Nutri-Score
  const risks = (p.health && p.health.cosmetic && p.health.risks) || null;
  const watch = risks ? risks.filter((r) => r.level === "eleve" || r.level === "modere").length : 0;
  const sub = med ? t("mode.med_line")
    : risks ? (s ? (watch ? t("mode.cos_line", { n: watch }) : t("mode.cos_none")) : t("mode.cos_noingr"))
    : s && s.nutriscore ? "Nutri-Score " + String(s.nutriscore).toUpperCase() : null;
  return (
    <View style={[{ borderRadius: R.lg, backgroundColor: h.color, padding: 18, gap: 6 }, lift()]} accessibilityRole="summary" accessibilityLabel={h.label}>
      <Text style={{ color: "rgba(255,255,255,0.85)", fontSize: 13, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, textAlign: dir().ta }}>{t("mode.health_kicker")}</Text>
      <View style={{ flexDirection: dir().row, alignItems: "flex-end", gap: 10 }}>
        <Text style={{ flex: 1, color: "#fff", fontSize: 28, fontWeight: "900", letterSpacing: -0.4, textAlign: dir().ta }}>{med ? t("kind.medicine") : s ? t(`grade.${s.grade}`) : t("mode.no_score")}</Text>
        {s && !med ? <Text style={{ color: "#fff", fontSize: 30, fontWeight: "900" }}>{s.score}<Text style={{ fontSize: 15, fontWeight: "700", color: "rgba(255,255,255,0.85)" }}>/100</Text></Text> : null}
      </View>
      {sub ? <Text style={{ color: "rgba(255,255,255,0.92)", fontSize: 14, fontWeight: "600", textAlign: dir().ta }}>{sub}</Text> : null}
    </View>
  );
}
const VERDICT_DOT = (st) => ({ halal_certifie: "#169B57", halal_probable: "#3E8A49", mashbouh: "#EE8A1F", haram: "#E0423A", inconnu: "#97A39C" })[st];

// Après un scan : un voile de la couleur du verdict descend du haut de l'écran et s'efface,
// en même temps que la vibration (réussite, attention ou erreur)
const FLASH = { halal_certifie: "#169B57", halal_probable: "#3E8A49", mashbouh: "#EE8A1F", haram: "#E0423A", inconnu: "#97A39C" };
function VerdictFlash({ status, color: forced }) {
  const v = useRef(new Animated.Value(0)).current;
  const [done, setDone] = useState(!ms(1));
  useEffect(() => {
    if (!ms(1)) return;
    if (typeof window !== "undefined" && window.__bayyinFlashHold) return v.setValue(1); // captures : le voile à son maximum
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 2, duration: 820, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start(() => setDone(true));
  }, []);
  if (done) return null;
  const color = forced || FLASH[status] || FLASH.inconnu;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: "75%", opacity: v.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] }),
      transform: [{ translateY: v.interpolate({ inputRange: [0, 1, 2], outputRange: [-30, 0, 40] }) }] }}>
      <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs><LinearGradient id="vflash" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.5} /><Stop offset="0.45" stopColor={color} stopOpacity={0.18} /><Stop offset="1" stopColor={color} stopOpacity={0} />
        </LinearGradient></Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#vflash)" />
      </Svg>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Fiche complète (chargement, en-tête, favoris, partage)
// ---------------------------------------------------------------------------
function SheetSkeleton({ preview }) {
  const meta = preview ? [preview.brand, preview.quantity].filter(Boolean).join(" · ") : "";
  return (
    <View style={{ gap: 18 }} accessible accessibilityLabel={t("msg.loading")}>
      {preview ? (
        // Déjà connu : la vraie photo et le vrai nom, le reste arrive
        <FadeIn distance={4}>
          <Row gap={14}>
            <View style={[{ borderRadius: 20, backgroundColor: C.surface, padding: 6 }, lift()]}><Thumb p={preview} size={96} radius={16} /></View>
            <View style={{ flex: 1, gap: 4 }}>
              <Txt numberOfLines={3} style={{ fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.3 }}>{nameOf(preview)}</Txt>
              {meta ? <Muted numberOfLines={1}>{meta}</Muted> : null}
              {/^\d+$/.test(preview.code) ? <Text style={{ color: C.faint, fontSize: 13, fontVariant: ["tabular-nums"], letterSpacing: 0.5, textAlign: dir().ta }}>{preview.code}</Text> : null}
            </View>
          </Row>
        </FadeIn>
      ) : (
        <Row gap={14}>
          <Skeleton width={84} height={84} radius={16} />
          <View style={{ flex: 1, gap: 10 }}>
            <Skeleton height={22} width="85%" />
            <Skeleton height={16} width="50%" />
          </View>
        </Row>
      )}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Skeleton height={128} radius={R.lg} style={{ flex: 1 }} width={null} />
        <Skeleton height={128} radius={R.lg} style={{ flex: 1 }} width={null} />
      </View>
      <Skeleton height={20} width="40%" />
      <Skeleton height={14} />
      <Skeleton height={14} width="90%" />
      <Skeleton height={70} radius={R.md} />
      <Skeleton height={70} radius={R.md} />
    </View>
  );
}

// Étoile des favoris : petit « pop » élastique et gerbe dorée quand on l'ajoute
function FavStar({ fav }) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!fav || !ms(1)) return;
    setN((x) => x + 1);
    v.setValue(0.6);
    Animated.spring(v, { toValue: 1, friction: 3, tension: 200, useNativeDriver: true }).start();
  }, [fav]);
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <Burst play={n} count={10} radius={26} size={5} colors={["#E9A100", "#F4C542", "#FFD87A"]} />
      <Animated.View style={{ transform: [{ scale: v }] }}>
        <Icon name="star" size={23} color={fav ? "#E9A100" : C.fg} fill={fav ? "#E9A100" : "none"} />
      </Animated.View>
    </View>
  );
}

export default function ProductSheet({ code, product, fromScan, revealed, onClose, onOpen, onScanAgain, onOcr, onGotoSettings, onGotoProfile, onCompare, toast }) {
  const lockedCmp = useLocked(); // cadenas sur « Comparer » sans Premium
  const insets = useSafeAreaInsets();
  const todayN = (() => { const d0 = new Date().setHours(0, 0, 0, 0); return getHistory().filter((e) => e.at >= d0).length; })(); // compteur du jour, après un scan
  const [state, setState] = useState(() =>
    product ? { p: product, loading: false } : { p: null, loading: true }
  );
  const [, setTick] = useState(0);

  useEffect(() => subscribe(() => setTick((n) => n + 1)), []);

  useEffect(() => {
    if (product) {
      setState({ p: product, loading: false });
      if (fromScan) { addToHistory(product); countScan(verdictOf(product).status); } // le verdict a déjà vibré dans la caméra
      return;
    }
    let alive = true;
    const saved = getEntry(code);
    if (saved && saved.p && saved.p.health && !fromScan) {
      // Fiche déjà vue : affichée tout de suite, puis rafraîchie
      setState({ p: saved.p, loading: false });
    } else {
      // Pendant le chargement : nom, marque et photo déjà connus s'affichent tout de suite
      const sl = getShopList().find((x) => x.code === code);
      setState({ p: null, loading: true, preview: (saved && saved.p) || (sl && sl.p) || previewOf(code) });
    }
    let told = null; // verdict déjà annoncé (fiche gardée sur le téléphone, réseau lent)
    const ready = (p) => {
      if (!alive) return;
      setState({ p, loading: false });
      addToHistory(p);
      const st = verdictOf(p).status;
      if (told === null) countScan(st);
      if (told === st) return; // le réseau confirme : rien à redire
      told = st;
      const alert = profileOf(p).alert;
      if (fromScan) (st === "haram" || alert === "no" ? haptic.error : st === "mashbouh" || alert ? haptic.warn : haptic.success)();
      announce(`${nameOf(p)}. ${t("detail.halal")} : ${S(st, "label")}`);
    };
    fetchProduct(code, { onCached: ready })
      .then((p) => {
        if (!alive) return;
        if (!p) {
          if (told !== null) return; // la fiche gardée reste affichée
          haptic.warn();
          return setState({ notFound: true, loading: false });
        }
        ready(p);
      })
      .catch((err) => {
        if (!alive) return;
        setState((s) => (s.p ? s : { error: err, loading: false }));
      });
    return () => {
      alive = false;
    };
  }, [code, product]);

  const p = state.p;
  const entry = p && getEntry(p.code);
  const fav = !!(entry && entry.fav);

  const onFav = () => {
    if (!p) return;
    if (!getEntry(p.code)) addToHistory(p);
    const on = toggleFav(p.code);
    on ? haptic.success() : haptic.tap();
    toast && toast(t(on ? "sheet.fav_added" : "sheet.fav_removed"));
  };
  // Partage : une image du verdict (carte), ou le texte quand l'image n'est pas possible
  const cardRef = useRef(null);
  const [card, setCard] = useState(false);
  const cardReady = useRef(null);
  if (typeof window !== "undefined" && window.__bayyin) window.__bayyin.shareCard = setCard; // captures automatiques (web)
  const onShare = async () => {
    if (!p) return;
    haptic.light();
    const s = scoreOf(p);
    const text = t("sheet.share_text", { name: nameOf(p), status: halalOn() ? S(verdictOf(p).status, "label") : healthTag(p).label, health: s ? t(kindOf(p) === "beauty" ? "sheet.share_cosmetic" : "sheet.share_health", { n: s.score }) : "" });
    const link = isBarcode(p.code) && shareUrl(p.code) ? `\n${shareUrl(p.code)}` : "";
    if (Platform.OS !== "web") {
      // La carte est dessinée hors de l'écran ; on attend que la photo du produit soit affichée (3,5 s au plus)
      const shown = new Promise((r) => { cardReady.current = r; });
      setCard(true);
      await Promise.race([shown, new Promise((r) => setTimeout(r, 3500))]);
      await new Promise((r) => setTimeout(r, 180)); // le temps de dessiner l'image
      const ok = await shareCardImage(cardRef, { name: nameOf(p), message: text + link });
      setCard(false);
      if (ok) return;
    }
    Share.share({ message: text + link }).catch(() => {});
  };

  // Onglet ouvert : chaque nouvelle fiche s'ouvre sur « Halal »
  const [tab, setTab] = useState("halal");
  useEffect(() => { setTab("halal"); }, [code]);
  if (typeof window !== "undefined" && window.__bayyin) window.__bayyin.sheetTab = setTab; // captures automatiques (web)
  // En-tête : icônes simples ; quand le verdict sort de l'écran, une vignette du produit remplace « Comparer »
  const headBtn = { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" };
  const scrollY = useRef(new Animated.Value(0)).current;
  const reveal = useRevealRoot();
  const heroEnd = useRef(420);
  const [compact, setCompact] = useState(false);
  const compactRef = useRef(false);
  const scrollRef = useRef(null);
  const onScrollJs = (e) => {
    reveal.onScroll();
    const c = e.nativeEvent.contentOffset.y > heroEnd.current - 60;
    if (c !== compactRef.current) { compactRef.current = c; setCompact(c); }
  };
  useEffect(() => { compactRef.current = false; setCompact(false); }, [code]);
  const lineOp = scrollY.interpolate({ inputRange: [0, 30], outputRange: [0, 1], extrapolate: "clamp" });
  const press = ({ pressed }) => [headBtn, pressed && { backgroundColor: C.tint, transform: [{ scale: 0.92 }] }];
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 6, zIndex: 2, backgroundColor: C.bg }}>
        <Pressable onPress={onClose} style={press} accessibilityRole="button" accessibilityLabel={t("sheet.back")} hitSlop={6}>
          <Icon name="back" size={24} color={C.fg} flip={dir().rtl} />
        </Pressable>
        <Text style={{ flex: 1, fontWeight: "800", fontSize: 17, color: C.fg, textAlign: dir().ta, paddingHorizontal: 4 }} numberOfLines={1}>
          {p ? nameOf(p) : state.notFound ? t("msg.notfound.t") : t("sheet.title")}
        </Text>
        {p && compact && p.image ? (
          <FadeIn distance={0}>
            <Pressable onPress={() => scrollRef.current && scrollRef.current.scrollTo({ y: 0, animated: true })} accessibilityRole="button" accessibilityLabel={nameOf(p)} hitSlop={6}
              style={{ width: 36, height: 36, borderRadius: 9, overflow: "hidden", backgroundColor: "#fff", marginHorizontal: 2 }}>
              <Img uri={p.image} style={{ width: 36, height: 36 }} transition={0} />
            </Pressable>
          </FadeIn>
        ) : p && onCompare && kindOf(p) !== "medicine" ? (
          <Pressable onPress={() => { haptic.tap(); onCompare(p.code, p); }} style={press} accessibilityRole="button" accessibilityLabel={t("cmp.title")} hitSlop={6}>
            <Glyph paths='<path d="M4 8h13l-3-3M20 16H7l3 3"/>' size={22} color={C.fg} width={2.1} />
            {lockedCmp ? <View pointerEvents="none" style={{ position: "absolute", top: 1, right: 0 }}><LockDot size={14} border={C.bg} /></View> : null}
          </Pressable>
        ) : null}
        {p && isBarcode(p.code) ? (
          <Pressable onPress={onShare} style={press} accessibilityRole="button" accessibilityLabel={t("sheet.share")} hitSlop={6}>
            <Icon name="share" size={22} color={C.fg} />
          </Pressable>
        ) : null}
        {p ? (
          <Pressable onPress={onFav} style={press} accessibilityRole="button" accessibilityState={{ selected: fav }} accessibilityLabel={t(fav ? "sheet.fav_remove" : "sheet.fav_add")} hitSlop={6}>
            <FavStar fav={fav} />
          </Pressable>
        ) : null}
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 0.5, backgroundColor: C.line, opacity: lineOp }} />
      </View>

      <RevealProvider value={reveal.value}>
      <Animated.ScrollView ref={scrollRef} style={{ flex: 1, backgroundColor: C.bg }} scrollEventThrottle={16} onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: onScrollJs })}
        stickyHeaderIndices={p && !state.loading && !state.notFound && !state.error ? [1] : undefined}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 30 + insets.bottom }}>
        {state.loading ? (
          <SheetSkeleton preview={state.preview} />
        ) : state.notFound ? (
          isMedicineCode(code) ? (
            <EmptyState pose="search" title={t("msg.notfound.t")} text={t("msg.med_notfound", { code })} />
          ) : (
            <EmptyState pose="search" title={t("msg.notfound.t")} text={`${t("notfound.lead")}\n${code}`} action={t("detail.photo_ingredients")} onAction={() => onOcr(code)} />
          )
        ) : state.error ? (
          <Message title={t("msg.load_error.t")} text={errorText(state.error)}>
            <Btn title={t("msg.retry")} onPress={() => onOpen(code)} />
            <Btn title={t("detail.photo_ingredients")} icon="doc" kind="white" onPress={() => onOcr(code)} />
          </Message>
        ) : p ? (
          productBlocks({ p, scanned: !!fromScan, onOpen, onGotoSettings, onGotoProfile, onOcr, onCompare, tab, setTab,
            onHeroEnd: (y) => { heroEnd.current = y; }, onTabChange: () => setTimeout(reveal.check, 120) })
        ) : null}
      </Animated.ScrollView>
      </RevealProvider>
      {fromScan && p && !state.loading ? <VerdictFlash key={p.code} status={verdictOf(p).status} color={halalOn() ? null : healthTag(p).color} /> : null}

      {card && p ? (
        // hors de l'écran pour le partage ; au centre pour les captures de contrôle (web)
        <View pointerEvents="none" style={Platform.OS === "web" ? { position: "absolute", top: 70, left: 0, right: 0, alignItems: "center" } : { position: "absolute", top: 0, left: 0, zIndex: -1, elevation: 0 }}>
          <ShareCard ref={cardRef} p={p} onReady={() => { if (cardReady.current) cardReady.current(); }} />
        </View>
      ) : null}
      {fromScan ? (
        <View style={{ padding: 12, paddingBottom: 12 + insets.bottom, backgroundColor: C.bg, gap: 8 }}>
          {todayN > 1 ? <Muted style={{ fontSize: 13, textAlign: "center" }}>{tn("sheet.today", todayN)}</Muted> : null}
          <Btn title={t("sheet.scan_again")} icon="scan" onPress={onScanAgain} />
        </View>
      ) : null}
    </View>
  );
}
