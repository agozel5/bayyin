// Pièces de la fiche produit, au design de la version web : en-tête, bandeau du verdict,
// fiabilité, chaîne de vérification, étiquette surlignée, points relevés, onglets.
import React, { useEffect, useRef, useState } from "react";
import { View, Pressable, Linking, Animated, Easing, ActivityIndicator } from "react-native";
import { Text } from "./Text";
import { loadCertified, verifyCertification } from "../../../public/lib/certcheck.js";
import { longDate } from "../recalls";
import { ms } from "../motion";
import PhotoZoom, { photoList } from "./PhotoZoom";
import Svg, { Circle, Rect, Defs, LinearGradient, RadialGradient, Stop } from "react-native-svg";
import { Glyph } from "./Art";
import { Khatam, Thumb, STATUS_GLYPH } from "./Cards";
import { Txt, Muted, Row, FadeIn } from "./ui";
import { useProgress, Burst } from "./Fx";
import { C, R, VERDICT, GRADE_COLORS, SEV_COLORS, RISK_COLORS, mix, dir, lift, isDark } from "../theme";
import { t, tn } from "../i18n";
import { getSettings } from "../storage";
import { inShopList, onShopList, toggleShopList } from "../shoplist";
import { S, nameOf, scoreOf, kindOf, flagLabel, flagReason, isBarcode } from "../view";
import { verdictConfidence } from "../../../public/lib/confidence.js";
import { readLabel } from "../../../public/lib/highlight.js";
import { normQuantity } from "../../../public/lib/off.js";
import { SOURCE_BY_ID, FLAG_SOURCES, FLAG_URLS } from "../../../public/lib/sources.js";
import { haptic } from "../motion";
import SchoolViews, { hasSchoolViews } from "./SchoolViews";

const open = (url) => Linking.openURL(url).catch(() => {});

// ---------- en-tête : photo, nom, marque · quantité, code ----------
// « Ajouter à ma liste » de courses : un toucher ajoute ou retire, la pastille change d'aspect
function ShopPill({ p }) {
  const [on, setOn] = useState(inShopList(p.code));
  useEffect(() => onShopList(() => setOn(inShopList(p.code))), [p.code]);
  const v = useRef(new Animated.Value(1)).current;
  const press = () => {
    const now = toggleShopList(p);
    if (now) haptic.success(); else haptic.tap();
    if (ms(1)) { v.setValue(0.85); Animated.spring(v, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }).start(); }
  };
  return (
    <Animated.View style={{ alignSelf: "flex-start", marginTop: 4, transform: [{ scale: v }] }}>
      <Pressable onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} hitSlop={6}
        style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 6, paddingHorizontal: 11, height: 30, borderRadius: 15, backgroundColor: on ? C.brand : pressed ? C.tint2 : C.tint })}>
        <Glyph paths={on ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : '<path d="M4 6h2l2 10h10l2-7H7"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>'} size={16} color={on ? "#fff" : C.brand} width={2.2} />
        <Text style={{ color: on ? "#fff" : C.brand, fontWeight: "800", fontSize: 13.5 }}>{t(on ? "shop.in" : "shop.add")}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function Top({ p }) {
  const meta = [p.brand, normQuantity(p.quantity)].filter(Boolean).join(" · ");
  const [zoom, setZoom] = useState(false);
  const nPhotos = photoList(p).length;
  const hasPhotos = nPhotos > 0;
  return (
    <Row gap={14} style={{ alignItems: "center" }}>
      <Pressable disabled={!hasPhotos} onPress={() => { haptic.tap(); setZoom(true); }} accessibilityRole="imagebutton" accessibilityLabel={t("zoom.open")}
        style={({ pressed }) => [{ borderRadius: 20, backgroundColor: C.surface, padding: 6, transform: [{ scale: pressed ? 0.96 : 1 }] }, lift()]}>
        <Thumb p={p} size={96} radius={16} />
        {/* Plusieurs photos : leur nombre (comme sur le web) ; une seule : la loupe */}
        {nPhotos > 1 ? (
          <View style={{ position: "absolute", bottom: 8, [dir().rtl ? "left" : "right"]: 8, flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 7, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.6)" }}>
            <Glyph paths='<rect x="4" y="6" width="13" height="13" rx="2"/><path d="M8 3h11a2 2 0 0 1 2 2v11"/>' size={14} color="#fff" width={2.2} />
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>{nPhotos}</Text>
          </View>
        ) : hasPhotos ? (
          <View style={{ position: "absolute", bottom: 8, [dir().rtl ? "left" : "right"]: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: "rgba(0,0,0,0.55)", alignItems: "center", justifyContent: "center" }}>
            <Glyph paths='<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4M11 8.5v5M8.5 11h5"/>' size={15} color="#fff" width={2.2} />
          </View>
        ) : null}
      </Pressable>
      {hasPhotos ? <PhotoZoom p={p} visible={zoom} onClose={() => setZoom(false)} /> : null}
      <View style={{ flex: 1, gap: 4 }}>
        <Txt style={{ fontSize: 22, lineHeight: 27, fontWeight: "800", letterSpacing: -0.3 }} numberOfLines={3}>{nameOf(p)}</Txt>
        {meta ? <Muted numberOfLines={1}>{meta}</Muted> : null}
        {/^\d+$/.test(p.code) ? <Text style={{ color: C.faint, fontSize: 13, fontVariant: ["tabular-nums"], letterSpacing: 0.5, textAlign: dir().ta }}>{p.code}</Text> : null}
        {isBarcode(p.code) && kindOf(p) !== "medicine" ? <ShopPill p={p} /> : null}
        {!hasPhotos && isBarcode(p.code) && !p.local && (kindOf(p) === "food" || kindOf(p) === "beauty") ? (
          <Pressable onPress={() => { haptic.tap(); open(`https://world.${kindOf(p) === "beauty" ? "openbeautyfacts" : "openfoodfacts"}.org/cgi/product.pl?type=edit&code=${p.code}`); }}
            accessibilityRole="link" accessibilityHint={t("sheet.add_photo_p")} hitSlop={6}
            style={({ pressed }) => ({ flexDirection: dir().row, alignSelf: "flex-start", alignItems: "center", gap: 6, marginTop: 4, paddingHorizontal: 11, height: 30, borderRadius: 15, backgroundColor: pressed ? C.tint2 : C.tint })}>
            <Glyph paths='<path d="M4 8.5A2 2 0 0 1 6 6.5h1.6l1.4-2h6l1.4 2H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M12 10.5v5M9.5 13h5"/>' size={16} color={C.brand} width={2.1} />
            <Text style={{ color: C.brand, fontWeight: "800", fontSize: 13.5 }}>{t("sheet.add_photo")}</Text>
          </Pressable>
        ) : null}
      </View>
    </Row>
  );
}

// ---------- anneau de la note sur 100 ----------
function Ring({ score, color, size = 50 }) {
  const r = (size - 7) / 2, c = 2 * Math.PI * r;
  const k = useProgress(`${score}`, { duration: 1000, delay: 250 });
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={mix(color, isDark() ? "#141B17" : "#FFFFFF", 0.22)} strokeWidth={5} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={`${(c * (score || 0) * k) / 100} ${c}`} />
      </Svg>
      <Text style={{ fontSize: 15, fontWeight: "800", color: C.fg, fontVariant: ["tabular-nums"] }}>{score == null ? "?" : Math.round(score * k)}</Text>
      <Text style={{ fontSize: 9, color: C.muted, marginTop: -2 }}>/100</Text>
    </View>
  );
}

// ---------- bandeau du verdict, avec la note santé en dessous ----------
// Reflet : une bande de lumière traverse la carte une fois, à l'ouverture de la fiche
function Sheen({ width }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ms(1) || !width) return;
    x.setValue(0);
    Animated.timing(x, { toValue: 1, duration: 1100, delay: 450, easing: Easing.bezier(0.45, 0.05, 0.25, 1), useNativeDriver: true }).start();
  }, [width]);
  if (!width) return null;
  const w = width * 0.45;
  return (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: -20, bottom: -20, left: 0, width: w,
      opacity: x.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1, 1, 0] }),
      transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-w * 1.3, width + w * 0.6] }) }, { skewX: "-14deg" }] }}>
      <Svg width={w} height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs><LinearGradient id="sh" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#fff" stopOpacity="0" /><Stop offset="0.3" stopColor="#fff" stopOpacity={isDark() ? 0.1 : 0.1} />
          <Stop offset="0.5" stopColor="#fff" stopOpacity={isDark() ? 0.28 : 0.42} /><Stop offset="0.7" stopColor="#fff" stopOpacity="0.1" /><Stop offset="1" stopColor="#fff" stopOpacity="0" />
        </LinearGradient></Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#sh)" />
      </Svg>
    </Animated.View>
  );
}

export function VerdictHero({ p, v, scanned }) {
  const s = scoreOf(p);
  const kind = kindOf(p);
  const vc = VERDICT[v.status];
  const school = getSettings().school;
  const kicker = t("detail.kicker", { s: t(`school.${school}`) });
  const gc = s ? GRADE_COLORS[s.grade] : null;
  const footBg = gc ? mix(gc, C.surface, isDark() ? 0.2 : 0.15) : C.surface;
  const pop = useRef(new Animated.Value(ms(1) ? 0 : 1)).current;
  const halo = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ms(1)) return;
    pop.setValue(0); halo.setValue(0);
    Animated.parallel([
      Animated.spring(pop, { toValue: 1, friction: 5, tension: 140, useNativeDriver: true }),
      Animated.timing(halo, { toValue: 1, duration: 900, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, [p.code, v.status]);
  // Après un scan : le verdict s'allume (halo autour de la carte, onde de lumière depuis l'icône)
  const glow = useRef(new Animated.Value(scanned && ms(1) ? 0 : 1)).current;
  const enter = useRef(new Animated.Value(ms(1) ? 0 : 1)).current; // la carte arrive en douceur (avec un léger rebond après un scan)
  const wave = useRef(new Animated.Value(scanned && ms(1) ? 0 : 1)).current;
  const [cardW, setCardW] = useState(0);
  useEffect(() => {
    if (!ms(1)) return;
    if (!scanned) {
      // Fiche ouverte depuis une liste : la carte du verdict apparaît pendant que la page finit de glisser,
      // au lieu d'être déjà là, d'un coup
      enter.setValue(0);
      Animated.timing(enter, { toValue: 1, duration: 420, delay: 140, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      return;
    }
    Animated.timing(glow, { toValue: 1, duration: 1100, delay: 100, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(wave, { toValue: 1, duration: 1000, delay: 120, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    enter.setValue(0);
    Animated.spring(enter, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
  }, [p.code]);

  // Les trois lignes de texte apparaissent l'une après l'autre
  const lines = useRef([0, 1, 2].map(() => new Animated.Value(ms(1) ? 0 : 1))).current;
  useEffect(() => {
    if (!ms(1)) return;
    lines.forEach((l) => l.setValue(0));
    Animated.stagger(80, lines.map((l) => Animated.timing(l, { toValue: 1, duration: 500, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }))).start();
  }, [p.code, v.status]);
  const lineStyle = (i) => ({ opacity: lines[i], transform: [{ translateY: lines[i].interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] });
  return (
    <Animated.View testID="verdict-hero" style={{ opacity: scanned ? 1 : enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [scanned ? 0.9 : 0.96, 1] }) }, { translateY: scanned ? 0 : enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
    {scanned ? (
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: R.xl, borderWidth: 3, borderColor: vc,
        opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.6, 0] }), transform: [{ scaleX: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }, { scaleY: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }} />
    ) : null}
    <View accessibilityRole="summary" accessibilityLabel={`${S(v.status, "label")}. ${S(v.status, "lead")}`} onLayout={(e) => setCardW(e.nativeEvent.layout.width)}
      style={{ borderRadius: R.xl, overflow: "hidden", backgroundColor: vc, shadowColor: vc, shadowOpacity: isDark() ? 0 : 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 5 }}>
      {/* Lumière douce en haut à gauche (comme le bandeau du web) */}
      <Svg pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
        <Defs><RadialGradient id="vlight" cx="28" cy="0" rx="85" ry="95" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#fff" stopOpacity={isDark() ? 0.16 : 0.26} /><Stop offset="0.38" stopColor="#fff" stopOpacity={isDark() ? 0.05 : 0.06} /><Stop offset="0.62" stopColor="#fff" stopOpacity="0" />
        </RadialGradient></Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#vlight)" />
      </Svg>
      {scanned ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 20, [dir().rtl ? "right" : "left"]: 20, width: 64, height: 64, borderRadius: 32, backgroundColor: "rgba(255,255,255,0.35)",
          opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0.6, 10] }) }] }} />
      ) : null}
      <View style={{ padding: 18, paddingBottom: 20, flexDirection: dir().row, gap: 16, alignItems: "center" }}>
        <Khatam opacity={0.2} />
        <View style={{ width: 68, height: 68, alignItems: "center", justifyContent: "center" }}>
          <Animated.View pointerEvents="none" style={{ position: "absolute", width: 68, height: 68, borderRadius: 34, borderWidth: 2, borderColor: "#fff",
            opacity: halo.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }), transform: [{ scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6] }) }] }} />
          <Burst play={scanned && v.status === "halal_certifie" ? p.code : 0} radius={62} />
          <Animated.View style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: "rgba(255,255,255,0.95)", alignItems: "center", justifyContent: "center",
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }, { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ["-25deg", "0deg"] }) }] }}>
            <Glyph paths={STATUS_GLYPH[v.status]} size={34} color={vc} width={2.8} />
          </Animated.View>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Animated.View style={lineStyle(0)}><Txt style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: "600" }}>{kicker}</Txt></Animated.View>
          <Animated.View style={lineStyle(1)}><Txt style={{ color: "#fff", fontSize: 27, lineHeight: 31, fontWeight: "800", letterSpacing: -0.4 }}>{S(v.status, "label")}</Txt></Animated.View>
          <Animated.View style={lineStyle(2)}><Txt style={{ color: "rgba(255,255,255,0.92)", fontSize: 14.5, lineHeight: 20 }}>{S(v.status, "lead")}</Txt></Animated.View>
        </View>
      </View>
      {kind !== "medicine" ? (
        <View style={{ flexDirection: dir().row, alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12, backgroundColor: footBg,
          borderTopWidth: gc ? 1 : 0, borderTopColor: gc ? mix(gc, C.surface, 0.35) : "transparent" }}>
          <Ring score={s ? s.score : null} color={gc || C.faint} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.muted, fontSize: 13, textAlign: dir().ta }}>{t(kind === "beauty" ? "detail.cosmetic" : "detail.health")}</Text>
            <Text style={{ color: gc ? mix(gc, C.fg, 0.75) : C.fg, fontSize: 17, fontWeight: "800", textAlign: dir().ta }}>
              {s ? t(`grade.${s.grade}`) : t(kind === "beauty" ? "detail.cosmetic_none_short" : "detail.not_rated")}
            </Text>
          </View>
          {gc ? <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: gc, shadowColor: gc, shadowOpacity: 0.9, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }} /> : null}
        </View>
      ) : null}
      <Sheen width={cardW} />
    </View>
    </Animated.View>
  );
}

// ---------- fiabilité du verdict ----------
export function Confidence({ p, v }) {
  // Ouvert d'emblée quand le verdict n'est pas certifié : on voit tout de suite ce qui a été vérifié
  const [openC, setOpen] = useState(false);
  const c = verdictConfidence(p, v);
  const bars = { high: 3, medium: 2, low: 1 }[c.level];
  const col = { high: C.cert, medium: C.doubt, low: C.haram }[c.level];
  return (
    <View style={[{ borderRadius: R.lg, backgroundColor: C.surface }, lift()]}>
      <Pressable onPress={() => { haptic.tap(); setOpen(!openC); }} accessibilityRole="button" accessibilityState={{ expanded: openC }}
        style={{ flexDirection: dir().row, alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 }}>
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 3 }}>
          {[1, 2, 3].map((i) => <View key={i} style={{ width: 5, height: 6 + i * 4, borderRadius: 2, backgroundColor: i <= bars ? col : C.tint2 }} />)}
        </View>
        <Text style={{ flex: 1, color: C.fg, fontSize: 15, textAlign: dir().ta }}>{t("conf.title")} : <Text style={{ fontWeight: "800" }}>{t(`conf.${c.level}`)}</Text></Text>
        <View style={{ transform: [{ rotate: openC ? (dir().rtl ? "-90deg" : "90deg") : "0deg" }] }}><Glyph name="chev" size={18} color={C.faint} /></View>
      </Pressable>
      {openC ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 14, gap: 8 }}>
          {c.reasons.map((r) => (
            <Row key={r.id} gap={10} style={{ alignItems: "flex-start" }}>
              <Glyph name={r.ok ? "check" : "dash"} size={18} color={r.ok ? C.cert : C.faint} width={2.4} />
              <Txt style={{ flex: 1, fontSize: 14.5, lineHeight: 20 }}>{t(`conf.r.${r.id}${r.ok ? "" : "_no"}`)}</Txt>
            </Row>
          ))}
          <Muted style={{ fontSize: 13.5, lineHeight: 19 }}>{t(`conf.${c.level}.p`)}</Muted>
        </View>
      ) : null}
    </View>
  );
}

// ---------- onglets de la fiche ----------
export function SheetTabs({ tabs, cur, onTab }) {
  // Pastille de l'onglet ouvert qui glisse d'un onglet à l'autre
  const [lay, setLay] = useState({});
  const x = useRef(new Animated.Value(0)).current;
  const w = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const L = lay[cur];
  useEffect(() => {
    if (!L) return;
    if (first.current || !ms(1)) { x.setValue(L.x); w.setValue(L.w); first.current = false; return; }
    Animated.parallel([
      Animated.spring(x, { toValue: L.x, friction: 9, tension: 120, useNativeDriver: false }),
      Animated.spring(w, { toValue: L.w, friction: 9, tension: 120, useNativeDriver: false }),
    ]).start();
  }, [cur, L && L.x, L && L.w]);
  return (
    <View style={[{ flexDirection: dir().row, padding: 4, borderRadius: 18, backgroundColor: C.surface, gap: 2 }, lift()]} accessibilityRole="tablist">
      {L ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: 4, bottom: 4, left: x, width: w, borderRadius: 14, backgroundColor: C.tint2 }} /> : null}
      {tabs.map((tb) => {
        const on = tb.id === cur;
        return (
          <Pressable key={tb.id} onPress={() => { haptic.tap(); onTab(tb.id); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
            onLayout={(e) => { const { x: lx, width } = e.nativeEvent.layout; setLay((o) => (o[tb.id] && o[tb.id].x === lx && o[tb.id].w === width ? o : { ...o, [tb.id]: { x: lx, w: width } })); }}
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: "auto", minWidth: 0, flexDirection: dir().row, alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 14, backgroundColor: !L && on ? C.tint2 : "transparent" }}>
            {tb.mark}
            {/* Libellés longs (allemand, néerlandais…) : le texte rétrécit dans son onglet au lieu de déborder sur le voisin */}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, fontSize: 14, fontWeight: on ? "800" : "600", color: on ? C.fg : C.muted }}>{tb.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- chaîne de vérification : ingrédients, origine, additifs, label ----------
const CHAIN_ICO = {
  ing: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  origin: '<path d="M8 4c0 3 1 4 4 4s4-1 4-4"/><path d="M6 10c0 6 2.5 10 6 10s6-4 6-10"/><path d="M10 14h4"/>',
  add: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M7.5 15h9"/>',
  cert: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
};
const MARK = { ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', bad: '<path d="M7 7l10 10M17 7L7 17"/>', warn: '<path d="M12 7v6"/><path d="M12 17h.01"/>', na: '<path d="M7 12h10"/>', none: '<path d="M7 12h10"/>' };
export function chainSteps(p, v) {
  const hasList = !!(p.ingredients || (p.raw && (p.raw.additives_tags || []).length)) || v.flags.length > 0;
  const step = (id, list) => {
    if (!hasList) return { id, state: "na", sub: t("chain.na") };
    const bad = list.filter((f) => f.severity === "haram"), doubt = list.filter((f) => f.severity === "mashbouh");
    const worst = bad.length ? bad : doubt;
    if (worst.length) return { id, state: bad.length ? "bad" : "warn", sub: flagLabel(worst[0]) + (worst.length > 1 ? ` +${worst.length - 1}` : "") };
    if (list.some((f) => f.covered)) return { id, state: "ok", sub: t("chain.covered") };
    return { id, state: "ok", sub: t("chain.ok") };
  };
  const cert = v.certification
    ? { id: "cert", state: "ok", sub: v.certification.organisme || t("detail.certified") }
    : v.certIgnored ? { id: "cert", state: "warn", sub: t("chain.cert_ignored") } : { id: "cert", state: "none", sub: t("chain.cert_none") };
  return [
    hasList ? { id: "ing", state: "ok", sub: t("chain.ing_ok") } : { id: "ing", state: "na", sub: t("chain.ing_none") },
    step("origin", v.flags.filter((f) => !f.code)),
    step("add", v.flags.filter((f) => f.code)),
    cert,
  ];
}
// Animation d'arrivée de la chaîne (comme le web) : chaque pastille apparaît à son tour,
// le trait se trace vers la suivante, le nom et le détail montent en fondu.
function useStagger(n, key) {
  const vals = useRef([]).current;
  while (vals.length < n) vals.push(new Animated.Value(ms(1) ? 0 : 1));
  useEffect(() => {
    if (!ms(1)) return;
    vals.forEach((x) => x.setValue(0));
    Animated.stagger(170, vals.slice(0, n).map((x) => Animated.timing(x, { toValue: 1, duration: 520, easing: Easing.bezier(0.3, 1.3, 0.5, 1), useNativeDriver: false }))).start();
  }, [key]);
  return vals;
}
export function Chain({ p, v }) {
  const steps = kindOf(p) === "medicine" ? [] : chainSteps(p, v);
  const an = useStagger(4, `${p.code}:${steps.map((x) => x.state).join(",")}`);
  if (!steps.length) return null;
  const col = (s) => ({ ok: C.cert, bad: C.haram, warn: C.doubt, na: C.faint, none: C.faint })[s];
  const pop = (x, d = 0) => ({ opacity: x.interpolate({ inputRange: [0, 0.4 + d, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }), transform: [{ scale: x.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] });
  const up = (x) => ({ opacity: x.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0, 1] }), transform: [{ translateY: x.interpolate({ inputRange: [0, 1], outputRange: [4, 0] }) }] });
  return (
    <View testID="verdict-chain" style={{ flexDirection: dir().row, backgroundColor: C.tint, borderRadius: R.lg, paddingVertical: 14, paddingHorizontal: 6 }}
      accessibilityLabel={steps.map((s) => `${t(`chain.s.${s.id}`)} : ${s.sub}`).join(" · ")}>
      {/* Traits entre les étapes : un calque derrière les pastilles (sinon un trait passerait sur la pastille précédente) */}
      <View pointerEvents="none" style={{ position: "absolute", top: 14 + 20, left: `${50 / steps.length}%`, right: `${50 / steps.length}%`, height: 3, flexDirection: dir().row, paddingHorizontal: 6 }}>
        {steps.slice(1).map((s, i) => (
          <View key={s.id} style={{ flex: 1, marginHorizontal: 22, height: 3, borderRadius: 2, backgroundColor: C.tint2, flexDirection: dir().row, overflow: "hidden" }}>
            <Animated.View style={{ height: 3, borderRadius: 2, width: an[i + 1].interpolate({ inputRange: [0, 0.6], outputRange: ["0%", "100%"], extrapolate: "clamp" }),
              backgroundColor: steps[i].state === "ok" && s.state !== "na" && s.state !== "none" ? col(s.state) : C.tint2 }} />
          </View>
        ))}
      </View>
      {steps.map((s, i) => (
        <View key={s.id} style={{ flex: 1, alignItems: "center", gap: 6 }}>
          <Animated.View style={[{ width: 44, height: 44, borderRadius: 22, borderWidth: 2.5, borderColor: col(s.state), backgroundColor: C.surface, alignItems: "center", justifyContent: "center" }, pop(an[i])]}>
            <Glyph paths={CHAIN_ICO[s.id]} size={21} color={col(s.state)} />
            <Animated.View style={[{ position: "absolute", bottom: -4, [dir().rtl ? "left" : "right"]: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: col(s.state), borderWidth: 2, borderColor: C.tint, alignItems: "center", justifyContent: "center" }, pop(an[i], 0.3)]}>
              <Glyph paths={MARK[s.state]} size={12} color="#fff" width={3} />
            </Animated.View>
          </Animated.View>
          <Animated.Text numberOfLines={1} style={[{ fontSize: 12.5, fontWeight: "800", color: C.fg }, up(an[i])]}>{t(`chain.s.${s.id}`)}</Animated.Text>
          <Animated.Text numberOfLines={2} style={[{ fontSize: 11.5, lineHeight: 14, color: s.state === "bad" || s.state === "warn" ? col(s.state) : C.muted, textAlign: "center", paddingHorizontal: 2, fontWeight: s.state === "bad" || s.state === "warn" ? "700" : "400" }, up(an[i])]}>{s.sub}</Animated.Text>
        </View>
      ))}
    </View>
  );
}

// ---------- un point relevé (ingrédient ou additif) ----------
export const sevColors = (sev) => SEV_COLORS[sev] || SEV_COLORS.info;
export function Pill2({ text, colors }) {
  return <View style={{ paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, backgroundColor: colors[1], alignSelf: "flex-start" }}><Text style={{ color: colors[0], fontSize: 12, fontWeight: "800" }}>{text}</Text></View>;
}
// Textes et instances de fatwa qui justifient le signalement, à ouvrir d'un toucher
function FlagSources({ ids, urls }) {
  const list = (ids || []).map((id) => SOURCE_BY_ID[id]).filter(Boolean);
  if (!list.length) return null;
  return (
    <Txt style={{ fontSize: 13, lineHeight: 19, color: C.muted }}>
      {t("detail.source")} :{" "}
      {list.map((src, i) => (
        <Text key={src.id} onPress={() => open((urls && urls[src.id]) || src.url)} accessibilityRole="link" style={{ color: C.brand, textDecorationLine: "underline" }}>
          {src.name}{i < list.length - 1 ? ", " : ""}
        </Text>
      ))}
    </Txt>
  );
}
export function FlagCard({ f, onGotoSettings }) {
  const [fg] = sevColors(f.severity);
  const bySetting = f.topic && f.decision ? (
    <Text style={{ fontSize: 13, color: C.muted, fontStyle: "italic", textAlign: dir().ta }}>
      {t("detail.by_setting", { topic: t(`topic.${f.topic}`), d: t(`decision.${f.decision}`).toLowerCase() })}{" "}
      <Text onPress={onGotoSettings} style={{ color: C.brand, fontWeight: "700", textDecorationLine: "underline", fontStyle: "normal" }}>{t("detail.change_setting")}</Text>
    </Text>
  ) : null;
  const foundIn = f.source && !f.code ? <Text style={{ fontSize: 12.5, color: C.faint, textAlign: dir().ta }}>{t("detail.found_in", { s: f.source })}</Text> : null;
  const sources = <FlagSources ids={FLAG_SOURCES[f.id]} urls={FLAG_URLS[f.id]} />;
  return (
    <View style={{ borderRadius: R.md, padding: 14, gap: 6, backgroundColor: C.tint, borderStartWidth: 4, borderStartColor: fg }}>
      <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Txt style={{ flex: 1, fontWeight: "800", fontSize: 15.5 }}>{flagLabel(f)}</Txt>
        <Pill2 text={t(`sev.${f.severity}`)} colors={sevColors(f.severity)} />
      </Row>
      {hasSchoolViews(f) ? (
        <SchoolViews f={f} title={flagLabel(f)} bySetting={bySetting} foundIn={foundIn} onGotoSettings={onGotoSettings}
          more={<><Muted style={{ fontSize: 14, lineHeight: 20 }}>{flagReason(f)}</Muted>{foundIn}{sources}</>} />
      ) : (
        <>
          <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{flagReason(f)}</Muted>
          {f.covered ? <Muted style={{ fontSize: 13, fontStyle: "italic" }}>{t("detail.covered")}</Muted>
            : bySetting}
          {foundIn}
          {sources}
        </>
      )}
    </View>
  );
}

// ---------- ce que dit l'étiquette : passages surlignés, explication au toucher ----------
const HL = { haram: () => [C.haram, isDark() ? "#4A1F1C" : "#FDE1DE"], mashbouh: () => [C.doubt, isDark() ? "#4A3416" : "#FFEBD1"], risk: () => [C.info, isDark() ? "#1B2C40" : "#E3EEFA"], info: () => [C.muted, C.tint2] };
export function Reader({ p, v, onGotoSettings }) {
  const [openI, setOpenI] = useState(null);
  const [more, setMore] = useState(false);
  if (!p.ingredients || kindOf(p) === "beauty") return null;
  const parts = readLabel(p.ingredients, { flags: v.flags, risks: (p.health && p.health.additives) || [] });
  const marks = parts.filter((x) => x.t === "hl");
  const long = p.ingredients.length > 380 && !more;
  let k = 0;
  const body = parts.map((x, idx) => {
    if (x.t === "text") return <Text key={idx}>{x.text}</Text>;
    if (x.t === "allergen") return <Text key={idx} style={{ fontWeight: "800" }}>{x.text}</Text>;
    const i = k++;
    const [fg, bg] = HL[x.kind]();
    return (
      <Text key={idx} onPress={() => { haptic.tap(); setOpenI(openI === i ? null : i); }} accessibilityRole="button"
        style={{ backgroundColor: bg, color: C.fg, textDecorationLine: "underline", textDecorationColor: fg, fontWeight: openI === i ? "800" : "600" }}>{x.text}</Text>
    );
  });
  const cur = openI != null ? marks[openI] : null;
  return (
    <View style={{ gap: 10 }}>
      <View>
        <Txt style={{ fontWeight: "800", fontSize: 17 }}>{t("reader.title")}</Txt>
        <Muted style={{ fontSize: 13.5 }}>{marks.length ? tn("reader.sum", marks.length) : t("reader.none")}</Muted>
      </View>
      <Txt numberOfLines={long ? 6 : undefined} style={{ fontSize: 16, lineHeight: 26 }}>{body}</Txt>
      {p.ingredients.length > 380 && !more ? <Pressable onPress={() => setMore(true)} accessibilityRole="button" hitSlop={8}><Text style={{ color: C.brand, fontWeight: "700", textAlign: dir().ta }}>{t("reader.more")}</Text></Pressable> : null}
      {cur ? (
        <View style={{ gap: 8 }}>
          {cur.flags.map((f) => <FlagCard key={f.id} f={f} onGotoSettings={onGotoSettings} />)}
          {cur.risk ? (
            <View style={{ borderRadius: R.md, padding: 14, gap: 6, backgroundColor: C.tint, borderStartWidth: 4, borderStartColor: RISK_COLORS[cur.risk.level][0] }}>
              <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
                <Txt style={{ flex: 1, fontWeight: "800" }}>{String(cur.risk.code).toUpperCase()} · {t(`addname.${String(cur.risk.code).toLowerCase()}`)}</Txt>
                <Pill2 text={t(`risk.${cur.risk.level}`)} colors={RISK_COLORS[cur.risk.level]} />
              </Row>
              <Muted style={{ fontSize: 14.5, lineHeight: 20 }}>{t(`risk.reason.${cur.risk.key}`)}</Muted>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// ---------- label de certification ----------
// Organismes dont la liste publiée est comparée automatiquement (data/certified.json), comme sur le web
const CERT_LISTED = ["avs", "achahada", "hmc"];
const CERT_LINKS = { AVS: "https://avs.fr/etablissements/index.html?category=fournisseurs" };
export function CertCard({ v, p }) {
  const c = v.certification;
  const checkable = !!(c && c.organismeId && !v.certIgnored && p && CERT_LISTED.includes(c.organismeId));
  const [r, setR] = useState(checkable ? "checking" : null);
  useEffect(() => {
    if (!checkable) return;
    let alive = true;
    setR("checking");
    loadCertified().then((db) => alive && setR(verifyCertification(p, db, c.organismeId))).catch(() => alive && setR(null));
    return () => { alive = false; };
  }, [p && p.code, checkable]);
  if (!c) return v.certIgnored ? (
    <Row gap={10} style={{ padding: 12, borderRadius: R.md, backgroundColor: C.tint }}><Glyph name="shield" size={18} color={C.muted} /><Muted style={{ flex: 1 }}>{t("certs.ignored", { org: v.certIgnored.organisme })}</Muted></Row>
  ) : null;
  const org = c.organisme;
  const state = r && r !== "checking" ? (r.status === "stamp" ? "verified" : r.status === "brand" ? "listed" : "missing") : null;
  const missing = state === "missing";
  const verifyUrl = org ? CERT_LINKS[org] || `https://duckduckgo.com/?q=${encodeURIComponent(`${org} halal ${(p && p.brand) || ""}`)}` : `https://duckduckgo.com/?q=${encodeURIComponent(`${(p && (p.brand || nameOf(p))) || ""} halal certification organisme`)}`;
  const vars = state ? { org, date: r.updated ? longDate(String(r.updated).slice(0, 10)) : "", match: r.match ? `\u2066${r.match}\u2069` : "" } : null;
  const text = r === "checking" ? t("certv.checking") : state ? t(missing ? "certv.missing" : r.status === "stamp" ? "certv.ok_stamp" : "certv.ok_brand", vars) : t("cert.unverified");
  const tone = missing ? { bg: isDark() ? "#3A2A12" : "#FFF3E0", line: isDark() ? "#5A3F17" : "#F6D7A8", fg: C.doubt } : { bg: isDark() ? "#173A27" : "#E2F5EA", line: isDark() ? "#24563A" : "#BFE6CF", fg: C.cert };
  return (
    <FadeIn key={state || String(r)} distance={4}>
    <View style={{ borderRadius: R.md, padding: 14, gap: 6, backgroundColor: tone.bg, borderWidth: 1, borderColor: tone.line }}>
      <Row gap={8}>
        <Glyph name="shield" size={19} color={tone.fg} />
        <Txt style={{ flex: 1, fontWeight: "800", color: tone.fg }}>{missing ? t("certv.missing_t", { org }) : state ? t("certv.ok_t") : t("detail.certified")}{!state && org ? ` · ${org}` : ""}</Txt>
        {state ? (
          <View style={{ flexDirection: dir().row, alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99, backgroundColor: tone.fg }}>
            {!missing ? <Glyph name="check" size={11} color="#fff" width={3} /> : null}
            <Text style={{ color: "#fff", fontSize: 11.5, fontWeight: "800" }}>{t(`certv.badge.${state}`)}</Text>
          </View>
        ) : r === "checking" ? <ActivityIndicator size="small" color={tone.fg} /> : null}
      </Row>
      <Muted style={{ fontSize: 13.5, lineHeight: 19 }}>{text}</Muted>
      {state && r.url ? (
        <Text onPress={() => open(r.url)} style={{ color: C.brand, fontWeight: "700", textDecorationLine: "underline", textAlign: dir().ta }}>{t("certv.list", { org })} ↗</Text>
      ) : !state ? (
        <Text onPress={() => open(verifyUrl)} style={{ color: C.brand, fontWeight: "700", textDecorationLine: "underline", textAlign: dir().ta }}>
          {org ? t("cert.verify", { org }) : t("cert.verify_any")} ↗
        </Text>
      ) : null}
    </View>
    </FadeIn>
  );
}

export function Disclaimer() {
  return (
    <Row gap={8} style={{ alignItems: "flex-start", paddingTop: 4 }}>
      <Glyph name="shield" size={16} color={C.faint} />
      <Text style={{ flex: 1, color: C.faint, fontSize: 12.5, lineHeight: 17, textAlign: dir().ta }}>{t("detail.disclaimer")}</Text>
    </Row>
  );
}

// Carte blanche arrondie qui contient un onglet
export function Panel({ children, gap = 16 }) {
  return <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, padding: 16, gap }, lift()]}>{children}</View>;
}
