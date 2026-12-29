// Accueil : bandeau vert (bonjour et bilan de la semaine, ou présentation), scan en un geste,
// derniers produits, réglage suivi, astuce du jour et ce que l'app vérifie.
import { useLocked, LockDot, GOLD } from "../components/PremiumLock";
import { PremiumPromoSheet, PremiumPromoCard } from "../components/PremiumPromo";
import { promoDue, promoNext, promoOpened } from "../promo";
import Ramadan from "../components/Ramadan";
import React, { useContext, useEffect, useRef, useState } from "react";
import { View, TextInput, Pressable, ScrollView, Animated, Easing, useWindowDimensions } from "react-native";
import { Text } from "../components/Text";
import { SvgXml } from "react-native-svg";
import { Logo } from "../components/Icon";
import { Tile, Glyph } from "../components/Art";
import { ProductCard, Khatam } from "../components/Cards";
import { Txt, Muted, Row, Message, FadeIn, FONT_MAX } from "../components/ui";
import Screen, { ScrollY } from "../components/Screen";
import { C, R, dir, lift, isDark, STATUS_COLORS } from "../theme";
import { t, tn, tPlain } from "../i18n";
import { halalOn, getHistory, getSettings, setSettings, getEntry } from "../storage";
import { fetchPlaces } from "../../../public/lib/places.js";
import { verdictOf, profileOf, nameOf } from "../view";
import { hasProfile } from "../core";
import { haptic, ms } from "../motion";
import { tourRef, tourScroll } from "../components/Tour";
import { cap, longDate } from "../recalls";
import { TOOL_ICONS, TOOL_COLORS, ChoiceSheet, ToolsSheet } from "../components/ToolKit";
import { changeLine } from "../recipewatch";
import { worse } from "../../../public/lib/recipe.js";

const TIP_COUNT = 8;
const BARCODE = `<svg viewBox="0 0 48 48"><rect width="48" height="48" rx="12" fill="#E8F5EE"/><g stroke="#16241C" stroke-width="2.4"><path d="M11 13v20M15 13v20M18.5 13v20M22.5 13v20M27 13v20M30.5 13v20M34.5 13v20M37.5 13v20"/></g></svg>`;
// Code-barres du bouton Scanner : un trait laser monte et descend (comme la version web)
function ScanArt() {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ms(1)) { y.setValue(0.5); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(y, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={{ width: 56, height: 56 }}>
      <SvgXml xml={BARCODE} width={56} height={56} />
      <Animated.View pointerEvents="none" style={{ position: "absolute", left: 7, right: 7, top: 0, height: 2.5, borderRadius: 2, backgroundColor: "#FF8A80",
        shadowColor: "#FF6B61", shadowOpacity: 0.9, shadowRadius: 5, shadowOffset: { width: 0, height: 0 },
        transform: [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [12, 42] }) }] }} />
    </View>
  );
}
const FEATURES = [
  ["halal", "#1A9C68", '<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9.5 12.5l2 2 3.5-4"/>'],
  ["health", "#E0457B", '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>'],
  ["beauty", "#8A63DA", '<path d="M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7zM7 10.5l6.5 6.5"/>'],
  ["profile", "#3D84DB", '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c1.2-3.8 4-5.5 7.5-5.5s6.3 1.7 7.5 5.5"/>'],
  ["add", "#9B79E2", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>'],
  ["alt", "#1FA597", '<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>'],
];
const WK = { ok: "#8FE3B8", doubt: "#FFC163", bad: "#FF8C80", other: "rgba(255,255,255,0.3)" };

function week(history) {
  const list = history.filter((e) => e.at > Date.now() - 7 * 864e5);
  const c = { ok: 0, doubt: 0, bad: 0, other: 0 };
  list.forEach((e) => {
    const st = verdictOf(e.p).status;
    if (st === "haram" || profileOf(e.p).alert === "no") c.bad++;
    else if (st === "mashbouh") c.doubt++;
    else if (st === "halal_certifie" || st === "halal_probable") c.ok++;
    else c.other++;
  });
  return { n: list.length, c };
}

// Boutons secondaires du bandeau vert : une pastille blanche avec l'icône, puis le texte
const HERO_ICONS = {
  photo: '<path d="M4 8.5V6.5A2.5 2.5 0 0 1 6.5 4h2M15.5 4h2A2.5 2.5 0 0 1 20 6.5v2M20 15.5v2a2.5 2.5 0 0 1-2.5 2.5h-2M8.5 20h-2A2.5 2.5 0 0 1 4 17.5v-2"/><path d="M8 9.5h8M8 12.5h8M8 15.5h4.5"/>',
  type: '<rect x="2.5" y="6" width="19" height="12" rx="3.5"/><path d="M6.5 12h.01M9.5 12h.01M12.5 12h.01" stroke-width="2.8"/><path d="M16.5 9v6"/>',
};
function HeroButton({ icon, text, onPress, on }) {
  return (
    <Pressable
      onPress={() => { haptic.light(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={text}
      style={({ pressed }) => ({ flex: 1, flexDirection: dir().row, alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 10,
        borderRadius: R.md, backgroundColor: on ? "#fff" : pressed ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.14)", transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: on ? "#0F6545" : "#fff", alignItems: "center", justifyContent: "center" }}>
        <Glyph paths={HERO_ICONS[icon]} size={22} color={on ? "#fff" : "#0F6545"} width={2} />
      </View>
      <Text numberOfLines={2} maxFontSizeMultiplier={1.3} adjustsFontSizeToFit minimumFontScale={0.75} style={{ color: on ? "#0F6545" : "#fff", fontWeight: "700", fontSize: 14, textAlign: dir().ta, flexShrink: 1 }}>{text}</Text>
    </Pressable>
  );
}

// Libellé des tuiles en une ou deux lignes, sans jamais couper un mot au milieu :
// un mot par ligne, et les mots composés longs (Boodschappenmodus, Halal-Geschäfte)
// coupés à un endroit correct avec un trait d'union. Le texte rétrécit ensuite pour tenir.
export function tileLines(label) {
  const words = String(label || "").trim().split(/\s+/);
  if (words.length === 1) {
    const w = words[0];
    if (w.length < 13) return [w];
    const h = w.indexOf("-");
    if (h > 2 && h < w.length - 3) return [w.slice(0, h + 1), w.slice(h + 1)];
    const m = w.match(/^(.{4,})(modus|modu|mode)$/i);
    if (m) return [m[1] + "-", m[2]];
    return [w];
  }
  if (words.length === 2) return words;
  // 3 mots ou plus : deux lignes aussi équilibrées que possible
  let best = 1, gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (d < gap) { gap = d; best = i; }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

// Taille du libellé : la ligne la plus longue doit tenir dans la tuile (lettres grasses ≈ 0,66 em)
export function tileFont(lines, width) {
  const longest = Math.max(...lines.map((l) => l.length), 1);
  return Math.max(9, Math.min(12, Math.floor((width / (longest * 0.66)) * 2) / 2));
}

const PREMIUM_TOOLS = ["aisle", "basket", "compare", "menu", "travel"]; // outils réservés à Premium
const TI = {
  aisle: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="8.5" cy="10" r="2.2"/><circle cx="15.5" cy="10" r="2.2"/><circle cx="12" cy="16" r="2.2"/>',
  places: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  basket: '<path d="M5 8h14l-1.5 11a1 1 0 0 1-1 .9H7.5a1 1 0 0 1-1-.9z"/><path d="M9 8l3-4 3 4"/>',
  compare: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
};
const GRID = '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>';
const SEC_ICONS = {
  store: '<path d="M3.5 5.5h2.2l2 10.5h9.5l2.2-7.5H6.6"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="16.5" cy="19.5" r="1.3"/>',
  resto: '<path d="M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6M10 6h4"/>',
  travel: '<path d="M2.5 19h19M4 15.5l3.5-.8 3-6L13 8l-1.5 6 6-1.4a1.6 1.6 0 0 1 .7 3.1L5.6 18.6z"/>',
};
// Raccourcis de l'accueil : les trois outils les plus utilisés (au départ : commerces, mode rayon, carte de restaurant)
const DEFAULT_FAV = ["places", "aisle", "menu"];
export function favTools() {
  const use = getSettings().toolUse || {};
  return [...DEFAULT_FAV, "basket", "compare", "travel"]
    .map((id, i) => [id, use[id] || 0, i])
    .sort((a, b) => b[1] - a[1] || a[2] - b[2])
    .slice(0, 3).map((x) => x[0]);
}
const markTool = (id) => { const use = { ...(getSettings().toolUse || {}) }; use[id] = (use[id] || 0) + 1; setSettings({ toolUse: use }); };
// Nombre de commerces à moins de 1 km, sans jamais demander la position : seulement si elle est déjà autorisée
async function nearCount(mode) {
  if (typeof window !== "undefined" && window.__bayyinPlacesAt) { const c = window.__bayyinPlacesAt; return (await fetchPlaces(c.lat, c.lon, 1000, mode)).list.length; }
  const Location = require("expo-location");
  const perm = await Location.getForegroundPermissionsAsync();
  if (!perm.granted) return 0;
  const pos = await Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 });
  if (!pos) return 0;
  const res = await fetchPlaces(pos.coords.latitude, pos.coords.longitude, 1000, mode);
  return res.list.length;
}
export default function ScanScreen({ onScan, onOpen, onOcr, onGoto, onGotoProfile, onRankings, onAisle, onPlaces, onCompare, onTravel, onMenu, onPremium, idle = true, still = false, recipeChanges = [], onOpenChanges, onDismissChanges, onBasketMode, onOpenBasket, basketCount = 0, recalls = [], onDismissRecalls, manualOpen, setManualOpen, status }) {
  const locked = useLocked(); // cadenas sur les fonctions Premium
  // Découverte de Premium : fenêtre après le 10e produit, au retour sur l'accueil, puis carte un mois après
  const cfg = getSettings();
  const due = onPremium ? promoDue({ locked, scans: cfg.scans, promo: cfg.promo, reviewAsked: cfg.reviewAsked, fresh: promoOpened() }) : null;
  const [promoOpen, setPromoOpen] = useState(false);
  const promoDone = () => setSettings({ promo: promoNext(getSettings().promo) });
  useEffect(() => {
    if (due !== "sheet" || !idle || promoOpen) return undefined;
    const id = setTimeout(() => { promoDone(); setPromoOpen(true); }, 900);
    return () => clearTimeout(id);
  }, [due, idle, promoOpen]);
  const tileW = (Math.min(useWindowDimensions().width, 700) - 40 - 30) / 4 - 6; // largeur utile d'une tuile d'outil
  const [toolsOpen, setToolsOpen] = useState(false); // panneau « Tous les outils »
  const [near, setNear] = useState(0); // commerces à moins de 1 km (seulement si la position est déjà autorisée)
  const tools = {
    aisle: { color: "#1FA597", paths: TI.aisle, label: t("aisle.title"), sub: t("aisle.promo"), go: onAisle },
    places: { color: "#2F6FC0", paths: TI.places, label: t(halalOn() ? "home.tool_places" : "mode.tool_places"), sub: t(halalOn() ? "tools.d_places" : "mode.tools_d_places"), go: onPlaces, free: true },
    basket: { color: "#E0457B", paths: TI.basket, label: t("basket.mode"), sub: t("tools.d_basket"), go: basketCount ? onOpenBasket : onBasketMode },
    compare: { color: "#4C64D6", paths: TI.compare, label: t("cmp.title"), sub: t("tools.d_compare"), go: onCompare },
    menu: { color: TOOL_COLORS.menu, paths: TOOL_ICONS.menu, label: t("menu.title"), sub: t("photo.menu_p"), go: onMenu },
    travel: { color: TOOL_COLORS.travel, paths: TOOL_ICONS.travel, label: t("travel.title"), sub: t("photo.travel_p"), go: onTravel },
  };
  const sheetItem = (id) => ({ id, color: tools[id].color, paths: tools[id].paths, title: tools[id].label, sub: tools[id].sub, free: tools[id].free,
    locked: locked && PREMIUM_TOOLS.includes(id), onPress: () => { markTool(id); tools[id].go && tools[id].go(); } });
  const openTools = () => {
    if (!getSettings().toolsSeen) setSettings({ toolsSeen: true });
    setToolsOpen(true);
    nearCount(halalOn() ? "halal" : "health").then((n) => setNear(n || 0)).catch(() => {});
  };
  const [code, setCode] = useState("");
  // Tirage vers le bas : le bandeau vert s'agrandit légèrement (effet élastique)
  const sy = useContext(ScrollY);
  const hero = sy && ms(1) ? [{ scale: sy.interpolate({ inputRange: [-120, 0], outputRange: [1.05, 1], extrapolate: "clamp" }) }] : [];
  const [error, setError] = useState(null);
  const [photoMenu, setPhotoMenu] = useState(false); // choix : liste d'ingrédients, étiquette étrangère, carte de restaurant
  if (typeof window !== "undefined" && window.__bayyin) window.__bayyinPhotoMenu = setPhotoMenu; // captures automatiques (web)
  const history = getHistory();
  const recent = history.slice(0, 10);
  const st = getSettings();
  const prof = st.profile;
  const profText = hasProfile(prof)
    ? [prof.diet ? t(`diet.${prof.diet}`) : null, ...prof.allergens.slice(0, 2).map((a) => t(`allergen.${a}`)), prof.allergens.length > 2 ? `+${prof.allergens.length - 2}` : null].filter(Boolean).join(" · ")
    : t("home.no_allergy");
  const tip = 1 + (Math.floor(Date.now() / 864e5) % TIP_COUNT);
  const wk = week(history);
  const returning = history.length > 0;

  const paste = async () => {
    try {
      const C2 = require("expo-clipboard");
      const txt = await C2.getStringAsync();
      const digits = String(txt || "").replace(/[^\d]/g, "").slice(0, 14);
      if (digits) { haptic.tap(); setCode(digits); setError(null); }
    } catch { /* presse-papiers indisponible */ }
  };
  const submit = () => {
    const digits = code.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 14) { haptic.error(); return setError(true); }
    setError(null);
    setCode(""); setManualOpen(false); // le champ ne reste pas ouvert au retour sur l'accueil
    onOpen(digits, { fromScan: true });
  };

  return (
    <Screen gap={18} scrollRef={tourScroll} still={still}>
      {/* En-tête : logo, nom, profil */}
      <Row style={{ justifyContent: "space-between" }}>
        <Row gap={10}>
          <View accessible={false} importantForAccessibility="no-hide-descendants"><Logo size={36} /></View>
          <Text style={{ fontSize: 22, fontWeight: "800", letterSpacing: -0.3, color: C.fg }}>{t("app.name")}</Text>
        </Row>
        <Pressable onPress={onGotoProfile} accessibilityRole="button" accessibilityLabel={t("settings.profile")} hitSlop={8}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center" }}>
          <Glyph name="user" size={21} color={C.fg} />
        </Pressable>
      </Row>

      {/* Bandeau vert */}
      <Animated.View style={{ borderRadius: R.xl, padding: 18, gap: 14, backgroundColor: isDark() ? "#0F4A35" : "#0F6545", overflow: "hidden", transform: hero,
        shadowColor: "#0F6545", shadowOpacity: isDark() ? 0 : 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 12 }, elevation: 6 }}>
        <Khatam />
        <FadeIn delay={0} style={{ gap: 8 }}>
          <Txt accessibilityRole="header" style={{ color: "#fff", fontSize: returning ? 30 : 27, lineHeight: returning ? 34 : 31, fontWeight: "800", letterSpacing: -0.5 }}>
            {returning ? t("home.greet") : tPlain("home.h1_html")}
          </Txt>
          {returning ? (
            <View style={{ gap: 8 }}>
              <Txt style={{ color: "rgba(255,255,255,0.92)", fontSize: 15, fontWeight: "600" }}>{wk.n ? tn("home.week", wk.n) : t("home.week_none")}</Txt>
              {wk.n ? (
                <View style={{ flexDirection: dir().row, gap: 4, height: 8 }}>
                  {["ok", "doubt", "bad", "other"].filter((k) => wk.c[k]).map((k) => <View key={k} style={{ flex: wk.c[k], borderRadius: 4, backgroundColor: WK[k] }} />)}
                </View>
              ) : null}
              <Row gap={14} style={{ flexWrap: "wrap" }}>
                {["ok", "doubt", "bad"].filter((k) => wk.c[k]).map((k) => (
                  <Row key={k} gap={6}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: WK[k] }} /><Text style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>{t(`home.wk_${k}`, { n: wk.c[k] })}</Text></Row>
                ))}
              </Row>
            </View>
          ) : (
            <Txt style={{ color: "rgba(255,255,255,0.88)", fontSize: 15, lineHeight: 21 }}>{t("home.lead")}</Txt>
          )}
        </FadeIn>

        <Pressable
          ref={tourRef("scan")}
          onPress={() => { haptic.light(); onScan(); }}
          accessibilityRole="button"
          accessibilityLabel={`${t("home.scan")}. ${t("home.kinds")}`}
          style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 14, padding: 14, borderRadius: R.lg, backgroundColor: "#fff", transform: [{ scale: pressed ? 0.98 : 1 }] })}
        >
          <ScanArt />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt style={{ color: "#16241C", fontWeight: "800", fontSize: 19 }}>{t("home.scan")}</Txt>
            <Txt style={{ color: "#5D6A63", fontSize: 13.5, lineHeight: 18 }}>{t("home.kinds")}</Txt>
          </View>
          <Glyph name="chev" size={20} color="#0F6545" />
        </Pressable>
        <View ref={tourRef("photo")} collapsable={false} style={{ flexDirection: dir().row, gap: 10 }}>
          <HeroButton icon="photo" text={t("home.photo_ingredients")} onPress={() => setPhotoMenu(true)} />
          <HeroButton icon="type" text={t("home.type_code")} on={manualOpen} onPress={() => setManualOpen(!manualOpen)} />
        </View>
        {manualOpen ? (
          <FadeIn delay={120} style={{ gap: 8 }}>
            <Txt style={{ color: "rgba(255,255,255,0.9)", fontSize: 14 }}>{t("home.manual_label")}</Txt>
            <Row>
              <TextInput value={code} onChangeText={(x) => setCode(x.replace(/[^\d]/g, "").slice(0, 14))} keyboardType="number-pad" contextMenuHidden={false} selectTextOnFocus={false} placeholder="3017620422003" placeholderTextColor="#97A39C" autoFocus returnKeyType="go"
                onSubmitEditing={submit} maxFontSizeMultiplier={FONT_MAX} accessibilityLabel={t("home.manual_label")}
                style={{ flex: 1, borderRadius: R.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 18, color: "#16241C", backgroundColor: "#fff" }} />
              <Pressable onPress={submit} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 18, paddingVertical: 13, borderRadius: R.md, backgroundColor: pressed ? "#0B5139" : "#1A9C68" })}>
                <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{t("home.verify")}</Text>
              </Pressable>
            </Row>
            {/* Coller un code copié ailleurs (message, site…) */}
            <Pressable onPress={paste} accessibilityRole="button" hitSlop={6} style={{ alignSelf: dir().rtl ? "flex-end" : "flex-start", flexDirection: dir().row, alignItems: "center", gap: 6, paddingVertical: 4 }}>
              <Glyph paths='<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2"/>' size={16} color="#fff" width={2} />
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 14, textDecorationLine: "underline" }}>{t("home.paste")}</Text>
            </Pressable>
            {error ? <Txt style={{ color: "#FFD3CE", fontSize: 14 }}>{t("msg.code_short.p")}</Txt> : null}
          </FadeIn>
        ) : null}
      </Animated.View>

      {/* Pendant le Ramadan : horaires du jour */}
      <Ramadan force={typeof window !== "undefined" && !!window.__bayyinRamadan} />

      {/* Rappel d'un produit de l'historique */}
      {recalls.length ? (() => {
        const h = recalls[0];
        const e = getEntry(h.code);
        const [fg, bg] = STATUS_COLORS.haram;
        return (
          <FadeIn delay={200}>
            <View accessibilityRole="alert" style={[{ flexDirection: dir().row, alignItems: "center", borderRadius: R.lg, backgroundColor: bg, borderWidth: 1, borderColor: fg + "55", overflow: "hidden" }, lift()]}>
              <Pressable onPress={() => onOpen(h.code)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, flexDirection: dir().row, alignItems: "center", gap: 12, padding: 14, opacity: pressed ? 0.7 : 1 })}>
                <Tile color={fg} paths='<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.5v.1"/>' size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ color: fg, fontWeight: "800", fontSize: 15.5 }}>{tn("recall.home", recalls.length)}</Txt>
                  <Muted style={{ fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>{t("recall.home_p", { name: e ? nameOf(e.p) : cap(h.fiche.n), d: longDate(h.fiche.d) })}</Muted>
                </View>
                <Glyph name="chev" size={17} color={fg} />
              </Pressable>
              <Pressable onPress={onDismissRecalls} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("recall.dismiss")} style={{ paddingHorizontal: 12, alignSelf: "stretch", justifyContent: "center" }}>
                <Glyph name="cross" size={17} color={C.muted} />
              </Pressable>
            </View>
          </FadeIn>
        );
      })() : null}

      {/* Recette modifiée d'un produit suivi */}
      {recipeChanges.length ? (() => {
        const c = recipeChanges[0];
        const bad = worse(c.before, c.after);
        const [fg, bg] = bad ? STATUS_COLORS.mashbouh : STATUS_COLORS.inconnu;
        return (
          <FadeIn delay={260}>
            <View accessibilityRole="alert" style={[{ flexDirection: dir().row, alignItems: "center", borderRadius: R.lg, backgroundColor: bad ? bg : C.surface, borderWidth: 1, borderColor: fg + "55", overflow: "hidden" }, lift()]}>
              <Pressable onPress={() => onOpen(c.code)} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, flexDirection: dir().row, alignItems: "center", gap: 12, padding: 14, opacity: pressed ? 0.7 : 1 })}>
                <Tile color={bad ? fg : "#4C64D6"} paths={TOOL_ICONS.recipe} size={40} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ color: bad ? fg : C.fg, fontWeight: "800", fontSize: 15.5 }}>{tn("recipe.home", recipeChanges.length)}</Txt>
                  <Muted style={{ fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>{c.name} · {changeLine(c)}</Muted>
                </View>
                <Glyph name="chev" size={17} color={C.faint} />
              </Pressable>
              <Pressable onPress={onDismissChanges} hitSlop={8} accessibilityRole="button" accessibilityLabel={t("recall.dismiss")} style={{ paddingHorizontal: 12, alignSelf: "stretch", justifyContent: "center" }}>
                <Glyph name="cross" size={17} color={C.muted} />
              </Pressable>
            </View>
          </FadeIn>
        );
      })() : null}

      {/* Outils : trois raccourcis (les plus utilisés) et « Tous les outils », rangés par situation */}
      <Txt accessibilityRole="header" style={{ fontSize: 20, fontWeight: "800", marginTop: 4, marginBottom: -2 }}>{t("tools.title")}</Txt>
      <View style={{ flexDirection: dir().row, gap: 10 }}>
        {[...favTools(), "all"].map((id) => {
          const tl = id === "all" ? { color: "#5E6B64", paths: GRID, label: t("tools.all"), go: openTools } : tools[id];
          const label = tl.label;
          const lk = locked && PREMIUM_TOOLS.includes(id) && !(id === "basket" && basketCount);
          const isNew = id === "all" && !getSettings().toolsSeen;
          return (
          <Pressable key={id} onPress={() => { haptic.tap(); if (id !== "all") markTool(id); tl.go && tl.go(); }} accessibilityRole="button" accessibilityLabel={(id === "basket" && basketCount ? `${label}, ${basketCount}` : label) + (lk ? `, ${t("premium.locked")}` : "") + (isNew ? `, ${t("tools.new")}` : "")}
            style={({ pressed }) => [{ flex: 1, alignItems: "center", gap: 8, paddingVertical: 14, paddingHorizontal: 2, borderRadius: R.lg, backgroundColor: C.surface, transform: [{ scale: pressed ? 0.95 : 1 }] }, lift()]}>
            <View>
              <Tile color={tl.color} paths={tl.paths} size={42} />
              {id === "basket" && basketCount ? (
                <View style={{ position: "absolute", top: -7, [dir().rtl ? "left" : "right"]: -9, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: C.brand, borderWidth: 2, borderColor: C.surface, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontSize: 11.5, fontWeight: "900" }}>{basketCount}</Text>
                </View>
              ) : null}
              {lk ? <View style={{ position: "absolute", top: -6, [dir().rtl ? "left" : "right"]: -8 }}><LockDot size={20} border={C.surface} /></View> : null}
            </View>
            {isNew ? (
              <View style={{ position: "absolute", top: -9, alignSelf: "center", paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 8, backgroundColor: C.brand, borderWidth: 2, borderColor: C.surface }}>
                <Text maxFontSizeMultiplier={1.1} style={{ color: "#fff", fontSize: 9.5, fontWeight: "900" }}>{t("tools.new")}</Text>
              </View>
            ) : null}
            {(() => { const ls = tileLines(label); const fs = tileFont(ls, tileW); return (
              <Text numberOfLines={ls.length} maxFontSizeMultiplier={1.15} adjustsFontSizeToFit minimumFontScale={0.6} style={{ alignSelf: "stretch", fontSize: fs, lineHeight: Math.round(fs * 1.25), fontWeight: "800", color: C.fg, textAlign: "center" }}>{ls.join("\n")}</Text>
            ); })()}
          </Pressable>
        ); })}
      </View>
      <ToolsSheet visible={toolsOpen} onClose={() => setToolsOpen(false)} title={t("tools.all")} subtitle={t("tools.all_p")}
        banner={near ? (
          <Pressable onPress={() => { haptic.tap(); setToolsOpen(false); setTimeout(() => { markTool("places"); onPlaces && onPlaces(); }, ms(1) ? 220 : 0); }} accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 10, padding: 13, marginTop: 6, borderRadius: 16, backgroundColor: pressed ? "#2F6FC033" : "#2F6FC01F", borderWidth: 1, borderColor: "#2F6FC040" })}>
            <Glyph paths={tools.places.paths} size={18} color="#5C93E6" width={2.2} />
            <Txt style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "700" }}>{tn(halalOn() ? "tools.near" : "mode.tools_near", near)}</Txt>
            <Glyph name="chev" size={16} color={C.faint} />
          </Pressable>
        ) : null}
        sections={[
          { title: t("tools.sec_store"), color: "#1FA597", icon: SEC_ICONS.store, items: ["aisle", "basket", "compare"].map(sheetItem) },
          { title: t("tools.sec_resto"), color: "#E46A3C", icon: SEC_ICONS.resto, items: ["menu", "places"].map(sheetItem) },
          { title: t("tools.sec_travel"), color: "#2F8FCF", icon: SEC_ICONS.travel, items: ["travel"].map(sheetItem) },
        ]}
        footer={locked && onPremium ? (
          <Pressable onPress={() => { haptic.tap(); setToolsOpen(false); setTimeout(onPremium, ms(1) ? 220 : 0); }} accessibilityRole="button"
            style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 12, marginTop: 14, padding: 14, borderRadius: 18, backgroundColor: pressed ? GOLD + "33" : GOLD + "1F", borderWidth: 1, borderColor: GOLD + "55" })}>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt style={{ fontWeight: "800", fontSize: 15.5 }}>{t("tools.prem_t")}</Txt>
              <Muted style={{ fontSize: 13 }}>{t("tools.prem_p")}</Muted>
            </View>
            <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, backgroundColor: GOLD }}>
              <Text style={{ fontWeight: "800", fontSize: 14, color: "#1D1606" }}>{t("tools.prem_go")}</Text>
            </View>
          </Pressable>
        ) : null} />

      <PremiumPromoSheet visible={promoOpen} onClose={() => setPromoOpen(false)} onGo={onPremium} />
      {due === "card" ? <PremiumPromoCard onClose={promoDone} onGo={onPremium} /> : null}

      {/* Classements : les meilleurs produits halal de chaque rayon */}
      <Pressable ref={tourRef("rankings")} onPress={() => { haptic.tap(); onRankings && onRankings(); }} accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: dir().row, alignItems: "center", gap: 14, paddingVertical: 16, paddingHorizontal: 16, borderRadius: R.lg, backgroundColor: C.surface, transform: [{ scale: pressed ? 0.98 : 1 }] }, lift()]}>
        <Tile color="#E2A812" paths='<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4"/>' size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt style={{ fontWeight: "800", fontSize: 17 }}>{t("rank.title")}</Txt>
          <Muted style={{ fontSize: 14, lineHeight: 19 }}>{t("rank.promo")}</Muted>
        </View>
        <Glyph name="chev" size={17} color={C.faint} />
      </Pressable>

      {status ? <Message title={status.title} text={status.text} /> : null}

      {/* Derniers produits */}
      {recent.length ? (
        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: "space-between" }}>
            <Txt accessibilityRole="header" style={{ fontSize: 21, fontWeight: "800" }}>{t("home.recent")}</Txt>
            <Pressable onPress={() => onGoto("history")} hitSlop={8} accessibilityRole="link"><Text style={{ color: C.brand, fontWeight: "700", fontSize: 15 }}>{t("home.see_all")}</Text></Pressable>
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 6, gap: 12, flexDirection: dir().row }}>
            {recent.map((e) => <ProductCard key={e.code} p={e.p} fav={e.fav} onPress={() => onOpen(e.code)} />)}
          </ScrollView>
        </View>
      ) : null}

      {/* Réglage suivi : avis et allergies, mène au profil */}
      <Pressable onPress={onGotoProfile} accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: dir().row, alignItems: "center", gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: R.md, backgroundColor: pressed ? C.tint : C.surface }, lift()]}>
        <Glyph name="user" size={18} color={C.brand} />
        <Text numberOfLines={1} style={{ flex: 1, color: C.muted, fontSize: 14, textAlign: dir().ta }}>
          <Text style={{ color: C.fg, fontWeight: "700" }}>{t("home.setting_line")} </Text>{t(`school.${st.school}`)} · {profText}
        </Text>
        <Glyph name="chev" size={16} color={C.faint} />
      </Pressable>

      {/* Astuce du jour */}
      <Row gap={12} style={{ backgroundColor: C.tint, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: 14, alignItems: "flex-start" }}>
        <Glyph name="bulb" size={20} color="#D9A81E" />
        <Txt style={{ flex: 1, fontSize: 14.5, lineHeight: 21 }}><Text style={{ fontWeight: "800", color: "#C99512" }}>{t("home.tip")} </Text>{t(`home.tip.${tip}`)}</Txt>
      </Row>

      {/* Ce que l'app vérifie (premiers usages) */}
      {history.length < 3 ? (
        <View style={{ gap: 12 }}>
          <Txt accessibilityRole="header" style={{ fontSize: 21, fontWeight: "800" }}>{t("home.know")}</Txt>
          <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: "hidden" }, lift()]}>
            {FEATURES.map(([id, color, paths], i) => (
              <Row key={id} gap={14} style={{ paddingVertical: 14, paddingHorizontal: 16, alignItems: "flex-start", borderTopWidth: i ? 0.5 : 0, borderTopColor: C.line }}>
                <Tile color={color} paths={paths} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt style={{ fontWeight: "700" }}>{t(`feat.${id}.t`)}</Txt>
                  <Muted style={{ fontSize: 14, lineHeight: 20 }}>{t(`feat.${id}.p`)}</Muted>
                </View>
              </Row>
            ))}
          </View>
        </View>
      ) : null}

      <ChoiceSheet visible={photoMenu} onClose={() => setPhotoMenu(false)} title={t("photo.choose_t")} items={[
        { id: "ing", color: TOOL_COLORS.ingredients, paths: TOOL_ICONS.ingredients, title: t("photo.ing_t"), sub: t("photo.ing_p"), onPress: () => onOcr(null) },
        { id: "travel", color: TOOL_COLORS.travel, paths: TOOL_ICONS.travel, title: t("travel.title"), sub: t("photo.travel_p"), onPress: onTravel, locked },
        { id: "menu", color: TOOL_COLORS.menu, paths: TOOL_ICONS.menu, title: t("menu.title"), sub: t("photo.menu_p"), onPress: onMenu, locked },
      ]} />

      <Row gap={8} style={{ justifyContent: "center" }}>
        <Glyph name="shield" size={17} color={C.brand} />
        <Text style={{ color: C.brand, fontWeight: "700", fontSize: 13 }}>{t("privacy.badge")}</Text>
      </Row>
    </Screen>
  );
}
