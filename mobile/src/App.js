// Bayyin — application native (iOS et Android).
// Cinq onglets en bas, et une pile d'écrans par-dessus : caméra, fiche produit, lecture d'étiquette.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { pingActive } from "./ping";
import { installDiag, dlog, diagTouch } from "./diag";
import { installPressFix } from "./pressfix";
installDiag();
installPressFix();
import { View, Image, Pressable, BackHandler, Animated, Easing, Dimensions, StyleSheet, Platform, Appearance, AppState } from "react-native";
import { Text, setTextSize, textScale } from "./components/Text";
import { StatusBar } from "expo-status-bar";
import { BlurView } from "expo-blur";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { scanFromURLAsync } from "expo-camera";
import Svg, { Defs, Rect, Stop, RadialGradient, LinearGradient as SvgLinearGradient } from "react-native-svg";
import ProductSheet from "./components/ProductSheet";
import CameraScanner from "./components/CameraScanner";
import OcrFlow from "./components/OcrFlow";
import ScanScreen from "./screens/ScanScreen";
import RankingsScreen from "./screens/RankingsScreen";
import { Khatam } from "./components/Cards";
import Guard from "./components/Guard";
import Onboarding from "./components/Onboarding";
import Tour, { tourRef } from "./components/Tour";
import { useEdgeSwipe, InnerBackContext, underStyle, underShade } from "./components/EdgeSwipe";
import BasketScreen from "./screens/BasketScreen";
import ShopListScreen from "./screens/ShopListScreen";
import { loadShopList } from "./shoplist";
import PremiumScreen from "./screens/PremiumScreen";
import PlacesScreen from "./screens/PlacesScreen";
import CompareScreen from "./screens/CompareScreen";
import AisleScreen from "./screens/AisleScreen";
import TravelScreen from "./screens/TravelScreen";
import MenuScreen from "./screens/MenuScreen";
import { initPremium, setPremiumAsk, canUse, onPremium, setPreview } from "./premium";
import { loadBasket, onBasket, addToBasket, setBasketProduct } from "./basket";
import { fetchProduct } from "./api";
import { addToHistory } from "./storage";
import SearchScreen from "./screens/SearchScreen";
import HistoryScreen from "./screens/HistoryScreen";
import AdditivesScreen from "./screens/AdditivesScreen";
import SettingsScreen from "./screens/SettingsScreen";
import { C, dir, applyTheme, isDark } from "./theme";
import { Glyph } from "./components/Art";
import { t, setLang, getLang } from "./i18n";
import { initStorage, getSettings, setSettings, subscribe, getHistory } from "./storage";
import { checkRecalls, dismissRecalls, notifyRecalls, setupNotifications, askNotifications, onNotificationOpen } from "./recalls";
import { registerBackground } from "./background";
import { listenLinks, setQuickActions } from "./links";
import { updateWidgets } from "./widget";
import { loadChanges, onChanges, unseenChanges, checkRecipes, markSeen, injectChange } from "./recipewatch";
import { normalizeScan } from "./core";
import { FadeIn } from "./components/ui";
import { haptic, ms, announce, SETTLE } from "./motion";

// Même ordre que la version web : le scanner au centre, en relief
const TABS = [
  { id: "search", icon: "search" },
  { id: "history", icon: "history" },
  { id: "scan", icon: "scan" },
  { id: "additives", icon: "flask" },
  { id: "settings", icon: "gear" },
];
const BARCODE_TYPES = ["ean13", "ean8", "upc_a", "upc_e"];
const TAB_GLYPH = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
  history: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M11 9v6M14 9v6M17 9v6"/>',
  additives: '<path d="M9 3h6M10 3v6.2L4.8 18a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3L14 9.2V3"/><path d="M7.5 15h9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};

// Bouton Scanner central (comme la version web) : sur l'accueil, il est plus foncé et un halo
// pulse autour pour montrer qu'un appui lance le scan ; ailleurs, un appui ramène à l'accueil.
function ScanOrb({ home, pressed }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!home || !ms(1)) { pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 1540, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.delay(660),
      Animated.timing(pulse, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [home]);
  return (
    <View style={{ marginTop: -30, width: 62, height: 62, borderRadius: 31, shadowColor: "#12724F", shadowOpacity: 0.55, shadowRadius: 11, shadowOffset: { width: 0, height: 10 }, elevation: 8 }}>
      {home ? (
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: -4, left: -4, right: -4, bottom: -4, borderRadius: 35, borderWidth: 2, borderColor: C.brand,
          opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }] }} />
      ) : null}
      <Animated.View style={{ width: 62, height: 62, borderRadius: 31, overflow: "hidden", backgroundColor: home ? (isDark() ? "#2BA273" : C.brandDark) : C.brand, alignItems: "center", justifyContent: "center",
        borderWidth: 4, borderColor: isDark() ? C.bg : "rgba(255,255,255,0.9)", transform: [{ scale: pressed ? 0.93 : 1 }] }}>
        <Khatam opacity={0.18} />
        <Glyph paths={TAB_GLYPH.scan} size={30} color="#fff" width={2.2} />
      </Animated.View>
    </View>
  );
}

// Barre d'onglets flottante, arrondie, avec le bouton Scanner en relief au centre
// Icône d'onglet : la pastille verte s'étire en place et l'icône rebondit quand l'onglet devient actif
function TabIcon({ id, on, pressed }) {
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    if (!ms(1)) return v.setValue(on ? 1 : 0);
    Animated.spring(v, { toValue: on ? 1 : 0, friction: 6, tension: 160, useNativeDriver: true }).start();
  }, [on]);
  const bounce = v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1.14, 1] });
  return (
    <View style={{ paddingHorizontal: 14, paddingVertical: 3, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.9 : 1 }] }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 999, backgroundColor: C.brandSoft, opacity: v, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }] }]} />
      <Animated.View style={{ transform: [{ scale: bounce }] }}>
        <Glyph paths={TAB_GLYPH[id]} size={23} color={on ? C.brand : C.muted} width={on ? 2.2 : 1.9} />
      </Animated.View>
    </View>
  );
}

function TabBar({ tab, onTab }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingBottom: Math.max(insets.bottom, 10) }}>
      <View style={{ flexDirection: dir().row, alignItems: "flex-end", backgroundColor: Platform.OS === "ios" ? (isDark() ? "rgba(22,29,25,0.92)" : "rgba(255,255,255,0.9)") : C.tabbar, borderRadius: 30, paddingTop: 8, paddingBottom: 8,
        borderWidth: 0.5, borderColor: isDark() ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)",
        shadowColor: "#000", shadowOpacity: isDark() ? 0.5 : 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}>
        {/* iPhone : verre dépoli derrière la barre (le contenu défile dessous) */}
        {Platform.OS === "ios" ? <BlurView intensity={60} tint={isDark() ? "dark" : "light"} style={[StyleSheet.absoluteFill, { borderRadius: 30, overflow: "hidden" }]} /> : null}
        {TABS.map((it) => {
          const on = tab === it.id;
          const scan = it.id === "scan";
          return (
            <Pressable
              key={it.id}
              ref={scan ? undefined : tourRef(it.id)}
              onPress={() => {
                haptic.tap();
                onTab(it.id);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={scan && on ? t("home.scan") : t(`tab.${it.id}`)}
              style={{ flex: 1, alignItems: "center", gap: 3 }}
            >
              {({ pressed }) => (<>
              {scan ? <ScanOrb home={on} pressed={pressed} /> : (
                <TabIcon id={it.id} on={on} pressed={pressed} />
              )}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2} style={{ alignSelf: "stretch", textAlign: "center", paddingHorizontal: 1, fontSize: 11, fontWeight: on || scan ? "700" : "600", color: on || scan ? C.brand : C.muted }}>
                {t(`tab.${it.id}`)}
              </Text>
              </>)}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// Changement de thème, de langue ou de taille du texte : l'ancien fond reste une fraction de seconde
// par-dessus le nouvel écran puis s'efface. Le voile est posé dans le même rendu que le nouvel écran
// (pas d'éclair), et son fondu ne démarre qu'une fois le voile affiché : auparavant il pouvait rester
// figé en aplat par-dessus l'écran avant de disparaître d'un coup.
function ThemeVeil({ k }) {
  const v = useRef(new Animated.Value(0)).current;
  const seen = useRef({ k, bg: C.bg });
  const [veil, setVeil] = useState(null);
  if (seen.current.k !== k) {
    const old = seen.current.bg;
    seen.current = { k, bg: C.bg };
    if (ms(1) && old !== C.bg) { v.setValue(1); setVeil({ color: old, k }); }
    else if (veil) setVeil(null);
  }
  useLayoutEffect(() => {
    if (!veil) return undefined;
    const anim = Animated.timing(v, { toValue: 0, duration: 240, easing: Easing.out(Easing.quad), useNativeDriver: true });
    anim.start(({ finished }) => { if (finished) setVeil((x) => (x && x.k === veil.k ? null : x)); });
    return () => anim.stop();
  }, [veil && veil.k]);
  if (!veil) return null;
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: veil.color, opacity: v }]} />;
}

function Toast({ text }) {
  const insets = useSafeAreaInsets();
  useEffect(() => announce(text), [text]);
  if (!text) return null;
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 20, right: 20, bottom: insets.bottom + 90, alignItems: "center" }}>
      <FadeIn key={text} distance={14}>
        <View style={{ backgroundColor: C.fg, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 18, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6 }}>
          <Text style={{ color: C.bg, fontWeight: "700", fontSize: 15, textAlign: "center" }}>{text}</Text>
        </View>
      </FadeIn>
    </View>
  );
}

// Un écran posé par-dessus les onglets, qui entre et sort en glissant.
// fiche produit : glisse depuis le bord (sens de lecture) ; lecture d'étiquette : monte ; caméra : fondu.
const SLIDE = ["sheet", "rankings", "basket", "shoplist", "premium", "places", "compare", "travel", "menu"];
function Layer({ kind, instant, leaving, onGone, hidden, onBack, onSwipeGone, shared, under, inner, children }) {
  const v = useRef(new Animated.Value(instant || !ms(1) ? 1 : 0)).current;
  // inner : retour intérieur de l'écran (voir useInnerBack), lu aussi par le bouton retour d'Android
  // Glissement depuis le bord : l'écran est déjà sorti quand le doigt lâche, on le retire sans autre animation
  const back = () => { if (inner.current) { inner.current(); return true; } if (onSwipeGone) { onSwipeGone(); return "manual"; } onBack(); return false; };
  const canSwipe = (SLIDE.includes(kind) || kind === "ocr") && !hidden;
  // sous-page intérieure ouverte (rayon des classements…) : c'est elle qui gère le glissement
  const swipe = useEdgeSwipe(back, () => canSwipe && !inner.current, hidden ? {} : shared);
  const [settled, setSettled] = useState(false); // entrée finie : position fixe (voir SETTLE)
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: ms(kind === "camera" ? 180 : SLIDE.includes(kind) ? 320 : 260), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => setSettled(true));
  }, []);
  useEffect(() => {
    if (!leaving) return;
    setSettled(false);
    Animated.timing(v, { toValue: 0, duration: ms(SLIDE.includes(kind) ? 260 : 200), easing: SLIDE.includes(kind) ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true }).start(() => onGone && onGone());
  }, [leaving]);
  const side = dir().rtl ? -1 : 1;
  const moving = SLIDE.includes(kind) || kind === "ocr";
  const fixed = SETTLE && settled && !leaving;
  const transform = fixed ? [] : under && shared
    ? underStyle(shared.dx, shared.active).transform // écran du dessous : il glisse avec le doigt
    : SLIDE.includes(kind)
      // arrive depuis le bord, opaque, comme sur iPhone (plus de fondu qui laisse voir l'écran du dessous)
      ? [{ translateX: Animated.add(v.interpolate({ inputRange: [0, 1], outputRange: [side * Dimensions.get("window").width, 0] }), swipe.dx) }]
      : kind === "ocr"
        ? [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [80, 0] }) }, { translateX: swipe.dx }]
        : [];
  return (
    // pointerEvents sur une View simple qui enveloppe la vue animée : sur Android (nouvelle architecture), ce
    // réglage posé sur une vue animée par le moteur natif n'était pas toujours mis à jour, et l'écran revenu
    // au premier plan restait sourd aux touchers (classements après une fiche, boutons, retour).
    <View style={StyleSheet.absoluteFill} pointerEvents={hidden || leaving ? "none" : "auto"}>
    <Animated.View
      {...swipe.panHandlers}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
      accessibilityElementsHidden={!!hidden}
      accessibilityViewIsModal={!hidden}
      style={[StyleSheet.absoluteFill, { backgroundColor: kind === "camera" || kind === "aisle" ? "#000" : C.bg, opacity: fixed || under || SLIDE.includes(kind) ? 1 : v, transform },
        !hidden && moving ? { shadowColor: "#000", shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: -side * 4, height: 0 } } : null]}
    >
      <InnerBackContext.Provider value={inner}><Guard onBack={onBack}>{children}</Guard></InnerBackContext.Provider>
      {under && shared ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }, underShade(shared.dx, shared.active)]} /> : null}
    </Animated.View>
    </View>
  );
}

function Main() {
  const [tab, setTab] = useState("scan");
  // Pile d'écrans au-dessus des onglets : { type: "camera" } | { type: "sheet", code, product?, fromScan } | { type: "ocr", code }
  const [stack, setStack] = useState([]);
  const [leaving, setLeaving] = useState(null); // clé de l'écran en train de se fermer
  const [, setTick] = useState(0);
  const [toastText, setToastText] = useState(null);
  const [manualOpen, setManualOpen] = useState(false);
  // Glissement de retour : valeurs partagées entre l'écran du dessus et celui du dessous
  const swipeShared = useRef({ dx: new Animated.Value(0), active: new Animated.Value(0) }).current;
  // Les onglets glissent avec le doigt seulement quand ils sont juste sous l'écran du dessus. Le style
  // animé reste toujours attaché (un style animé retiré laisse la vue à sa dernière position).
  const tabGate = useRef(new Animated.Value(0)).current;
  const tabActive = useRef(Animated.multiply(swipeShared.active, tabGate)).current;
  const swipedAway = useRef(false);
  const [homeStatus, setHomeStatus] = useState(null);
  const [focus, setFocus] = useState({ target: null, n: 0 });
  const [tour, setTour] = useState(null); // étape de la visite guidée affichée, ou null
  const toastTimer = useRef(null);
  const nonce = useRef(0);

  useEffect(
    () =>
      subscribe((what) => {
        if (what === "settings") { setLang(getSettings().lang); applyTheme(getSettings().theme); rootBg(); setTextSize(getSettings().textSize); setQuickActions(); }
        // Alertes de rappel : autorisation demandée une fois, quand l'historique a quelques produits
        if (what === "history" || what === "settings") updateWidgets(getHistory());
        if (what === "history" && getHistory().length >= 2 && !getSettings().notifAsked && Platform.OS !== "web") setTimeout(() => askNotifications(), 1200);
        setTick((n) => n + 1);
      }),
    []
  );

  // Premium : achats intégrés ; une fonction réservée ouvre la page Premium
  useEffect(() => {
    initPremium();
    setPremiumAsk((feature) => push({ type: "premium", feature }));
    return onPremium(() => setTick((n) => n + 1));
  }, []);

  // Mode courses : panier gardé sur le téléphone
  const [basketMode, setBasketMode] = useState(false);
  const [basketCount, setBasketCount] = useState(0);
  useEffect(() => { loadBasket(); loadShopList(); return onBasket((l) => setBasketCount(l.length)); }, []);
  const basketAdd = (code) => {
    const added = addToBasket(code);
    const product = fetchProduct(code).then((p) => { if (p) { setBasketProduct(code, p); addToHistory(p); } return p; }).catch(() => null);
    return { added, product };
  };

  // Rappels : vérifiés au démarrage, au retour dans l'app et en arrière-plan
  const [recalls, setRecalls] = useState([]);
  const openRef = useRef(null);
  // Recettes modifiées des produits suivis (vérifiées au plus toutes les six heures)
  const [recipeChanges, setRecipeChanges] = useState([]);
  useEffect(() => {
    loadChanges().then(() => setRecipeChanges(unseenChanges()));
    return onChanges(() => setRecipeChanges(unseenChanges()));
  }, []);
  const refreshRecalls = useCallback(async (force = false) => {
    checkRecipes().catch(() => {});
    const hits = await checkRecalls({ force }).catch(() => []);
    setRecalls(hits);
    updateWidgets(getHistory(), hits.map((h) => h.code)); // bandeau « rappel » des widgets
    notifyRecalls(hits, { send: false }).catch(() => {});
  }, []);
  useEffect(() => {
    setupNotifications();
    registerBackground();
    refreshRecalls();
    const off = onNotificationOpen((code) => openRef.current && openRef.current({ type: "product", code }));
    const offLinks = listenLinks((l) => openRef.current && openRef.current(l));
    setQuickActions();
    pingActive();
    const sub = AppState.addEventListener("change", (st) => { if (st === "active") { refreshRecalls(); pingActive(); } });
    return () => { off(); offLinks(); sub.remove(); };
  }, []);

  const toast = useCallback((text) => {
    setToastText(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 2200);
  }, []);

  const top = stack[stack.length - 1];
  useEffect(() => { // journal technique : écrans ouverts
    dlog("écran", `onglet=${tab} pile=[${stack.map((it) => it.type).join(",")}]${leaving ? " sortie=" + (stack.find((it) => it.key === leaving) || {}).type : ""}`);
  }, [stack, leaving, tab]);
  const push = (screen, { replace = false } = {}) => {
    // Un écran en train de sortir quitte la pile tout de suite : sinon, il y restait invisible sous le
    // nouvel écran, puis réapparaissait « en dessus » hors de l'écran et bloquait tous les touchers.
    const out = leaving;
    setLeaving(null);
    setStack((s) => {
      const kept = out ? s.filter((it) => it.key !== out) : s;
      const topOut = out && s.length && s[s.length - 1].key === out; // l'écran remplacé est déjà parti
      return [...(replace && !topOut ? kept.slice(0, -1) : kept), { ...screen, key: ++nonce.current }];
    });
  };
  // Fermeture animée : l'écran glisse, puis il est retiré de la pile.
  const pop = () => {
    if (!top || leaving) return;
    setLeaving(top.key);
  };
  // Retour intérieur de chaque écran de la pile (clé → { current: fonction | null })
  const innerRefs = useRef({});
  const tabInner = useRef(null); // retour intérieur de l'onglet affiché
  const innerOf = (key) => innerRefs.current[key] || (innerRefs.current[key] = { current: null });
  const removeTop = (key) => {
    delete innerRefs.current[key];
    setStack((s) => s.filter((it) => it.key !== key)); // retiré où qu'il soit dans la pile
    setLeaving((l) => (l === key ? null : l));
  };
  const removeSwiped = (key) => { swipedAway.current = true; removeTop(key); };
  // Après chaque changement de la pile, avant l'affichage : position du glissement remise à zéro
  // (écran retiré par le geste) et onglets reliés au geste seulement s'ils sont juste dessous.
  useLayoutEffect(() => {
    tabGate.setValue(stack.length === 1 && SLIDE.includes(stack[0].type) ? 1 : 0);
    if (swipedAway.current) { swipedAway.current = false; swipeShared.dx.setValue(0); swipeShared.active.setValue(0); }
  }, [stack]);
  const clearStack = () => {
    setLeaving(null);
    setStack([]);
  };

  // Bouton retour d'Android : ferme d'abord l'écran du dessus.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (tour !== null) {
        endTour();
        return true;
      }
      if (stack.length) {
        // l'écran du dessus a une sous-page ouverte (rayon des classements…) : c'est elle qui se ferme
        const innerBack = top && innerRefs.current[top.key] && innerRefs.current[top.key].current;
        if (innerBack && leaving !== top.key) innerBack();
        else pop();
        return true;
      }
      // onglet avec une page intérieure ouverte (page des Réglages, liste de l'historique, résultats d'un rayon)
      if (tabInner.current) {
        tabInner.current();
        return true;
      }
      if (tab !== "scan") {
        setTab("scan");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [stack, tab, leaving, tour]);

  const openProduct = (code, { fromScan = false, product = null, replace, revealed = false } = {}) => {
    const onTop = top && (top.type === "sheet" || top.type === "camera" || top.type === "ocr");
    push({ type: "sheet", code, product, fromScan, revealed }, { replace: replace ?? !!onTop });
  };
  // Lien, raccourci de l'icône, widget ou notification
  openRef.current = (l) => {
    setTour(null);
    if (l.type === "product") return openProduct(l.code, { replace: false });
    if (l.type === "scan") { clearStack(); setTab("scan"); return openCamera(); }
    if (l.type === "rankings") { clearStack(); setTab("scan"); return push({ type: "rankings" }); }
    // Widgets : mode courses, photo des ingrédients, commerces halal
    if (l.type === "basket") { clearStack(); setTab("scan"); if (!canUse("basket")) return; setBasketMode(true); return openCamera(); }
    if (l.type === "photo") { clearStack(); setTab("scan"); return push({ type: "ocr", code: null, photo: null }); }
    if (l.type === "places") { clearStack(); setTab("scan"); return push({ type: "places" }); }
    clearStack();
    setTab(l.type);
  };
  const openCamera = ({ replace = false } = {}) => {
    setHomeStatus(null);
    push({ type: "camera" }, { replace });
  };
  const openOcr = (code, photo) => push({ type: "ocr", code: code || null, photo: photo || null }, { replace: !!top && !photo });
  const gotoSettings = (target = "school") => {
    clearStack();
    setTab("settings");
    setFocus((f) => ({ target, n: f.n + 1 }));
  };
  const gotoProfile = () => gotoSettings("profile");
  // Visite guidée : à la première ouverture, puis depuis Réglages › Comment ça marche
  const startTour = (n = 0) => {
    clearStack();
    setTab("scan");
    setTour(n);
  };
  const endTour = () => {
    setTour(null);
    if (!getSettings().toured) setSettings({ toured: true });
  };
  // Premier lancement : accueil guidé (langue, avis, profil), puis la visite guidée
  const [onboard, setOnboard] = useState(() => !getSettings().onboarded && !(typeof window !== "undefined" && window.__bayyinShots));
  useEffect(() => {
    if (onboard || getSettings().toured) return;
    // La visite éclaire des éléments de l'accueil : si on a changé d'onglet entre-temps,
    // on revient d'abord sur l'accueil, sinon les halos sont mesurés sur un écran caché (décalés)
    const id = setTimeout(() => setTour((v) => { if (v !== null) return v; clearStack(); setTab("scan"); return 0; }), 900);
    return () => clearTimeout(id);
  }, [onboard]);

  // Android : lecture du code-barres sur une photo
  const photoBarcode = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setHomeStatus({ title: t("cam.err.denied.t"), text: t("cam.err.denied.p") });
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
      if (res.canceled || !res.assets || !res.assets[0]) return;
      setHomeStatus({ title: t("cam.reading"), text: "" });
      const found = await scanFromURLAsync(res.assets[0].uri, BARCODE_TYPES);
      const code = (found || []).map((r) => normalizeScan(r.data)).find(Boolean);
      if (!code) {
        haptic.warn();
        return setHomeStatus({ title: t("msg.photo_unreadable.t"), text: t("msg.photo_unreadable.p") });
      }
      setHomeStatus(null);
      haptic.success();
      openProduct(code, { fromScan: true });
    } catch {
      setHomeStatus({ title: t("msg.reader_error.t"), text: t("msg.photo_unreadable.p") });
    }
  };

  const changeTab = (id) => {
    clearStack();
    setBasketMode(false);
    setManualOpen(false); // « Taper le code » se referme quand on change d'onglet
    setTab(id);
  };
  // Caméra fermée : le prochain scan repart du mode normal (pas du mode courses)
  const hasCamera = stack.some((x) => x.type === "camera");
  useEffect(() => { if (!hasCamera) setBasketMode(false); }, [hasCamera]);

  let page;
  if (tab === "scan")
    page = (
      <ScanScreen
        onScan={() => openCamera()}
        onOpen={(code, o) => openProduct(code, o)}
        onOcr={openOcr}
        onPhotoBarcode={photoBarcode}
        onGoto={changeTab}
        onGotoSettings={() => gotoSettings()}
        onGotoProfile={gotoProfile}
        onRankings={() => push({ type: "rankings" })}
        onAisle={() => { if (canUse("aisle")) push({ type: "aisle" }); }}
        onPlaces={() => push({ type: "places" })}
        onTravel={() => { if (canUse("travel")) push({ type: "travel" }); }}
        onMenu={() => { if (canUse("menu")) push({ type: "menu" }); }}
        onPremium={() => push({ type: "premium" })}
        idle={!stack.length && !onboard && tour === null}
        still={tour !== null}
        onCompare={() => { if (canUse("compare")) push({ type: "compare" }); }}
        onBasketMode={() => { if (!canUse("basket")) return; setBasketMode(true); openCamera(); }}
        onOpenBasket={() => push({ type: "basket" })}
        basketCount={basketCount}
        recalls={recalls}
        onDismissRecalls={() => { dismissRecalls(recalls); setRecalls([]); }}
        recipeChanges={recipeChanges}
        onDismissChanges={() => markSeen(recipeChanges.map((c) => c.code))}
        manualOpen={manualOpen}
        setManualOpen={setManualOpen}
        status={homeStatus}
      />
    );
  if (tab === "search") page = <SearchScreen onOpen={(code) => openProduct(code)} onScan={() => openCamera()} toast={toast}
    onCompare={(code, p) => { if (canUse("compare")) push({ type: "compare", base: code, baseP: p }); }} />;
  if (tab === "history") page = <HistoryScreen onOpen={(code) => openProduct(code)} onScan={() => openCamera()} toast={toast} onShopList={() => push({ type: "shoplist" })}
    onCompare={(code, p) => { if (canUse("compare")) push({ type: "compare", base: code, baseP: p }); }} />;
  if (tab === "additives") page = <AdditivesScreen onGotoSettings={() => gotoSettings()} />;
  if (tab === "settings") page = <SettingsScreen focus={focus} toast={toast} onTour={() => startTour(0)} onPremium={() => push({ type: "premium" })} />;

  const renderScreen = (item) => {
    if (item.type === "camera")
      return (
        <CameraScanner
          onCode={(code, o) => openProduct(code, { fromScan: true, replace: true, product: o && o.product, revealed: !!(o && o.revealed) })}
          onAisle={() => { if (canUse("aisle")) push({ type: "aisle" }, { replace: true }); }}
          onClose={pop}
          onPhoto={Platform.OS !== "web" ? () => { pop(); photoBarcode(); } : undefined}
          basket={basketMode}
          onToggleBasket={() => { const on = !basketMode; if (on && !canUse("basket")) return; setBasketMode(on); toast(t(on ? "basket.on_toast" : "basket.off_toast")); }}
          onBasketAdd={basketAdd}
          basketCount={basketCount}
          onOpenBasket={() => push({ type: "basket" }, { replace: true })}
          onManual={() => {
            clearStack();
            setTab("scan");
            setManualOpen(true);
          }}
        />
      );
    if (item.type === "sheet")
      return (
        <ProductSheet
          code={item.code}
          product={item.product}
          fromScan={item.fromScan}
          revealed={item.revealed}
          onClose={pop}
          onOpen={(code) => push({ type: "sheet", code, fromScan: false }, { replace: code === item.code })}
          onScanAgain={() => openCamera({ replace: true })}
          onOcr={openOcr}
          onGotoSettings={() => gotoSettings()}
          onGotoProfile={gotoProfile}
          onCompare={(code, bp) => { if (canUse("compare")) push({ type: "compare", base: code, baseP: bp }); }}
          toast={toast}
        />
      );
    if (item.type === "places") return <PlacesScreen onClose={pop} />;
    if (item.type === "travel") return <TravelScreen onClose={pop} onOpenProduct={(p) => push({ type: "sheet", code: p.code, product: p, fromScan: false })} />;
    if (item.type === "menu") return <MenuScreen onClose={pop} />;
    if (item.type === "compare") return <CompareScreen base={item.base} baseP={item.baseP} onClose={pop} onScan={() => openCamera({ replace: true })} onOpen={(code) => push({ type: "sheet", code, fromScan: false })} />;
    if (item.type === "aisle") return <AisleScreen onClose={pop} onOpen={(code, o) => push({ type: "sheet", code, fromScan: false, ...(o || {}) })} />;
    if (item.type === "premium") return <PremiumScreen onClose={pop} feature={item.feature} toast={toast} />;
    if (item.type === "shoplist")
      return <ShopListScreen onClose={pop} toast={toast} onOpen={(code) => push({ type: "sheet", code, fromScan: false })} />;
    if (item.type === "basket")
      return <BasketScreen onClose={pop} toast={toast} onScan={() => { setBasketMode(true); openCamera({ replace: true }); }} onOpen={(code, o) => push({ type: "sheet", code, fromScan: false, ...(o || {}) })} />;
    if (item.type === "rankings")
      return <RankingsScreen onClose={pop} onOpen={(code, o) => push({ type: "sheet", code, fromScan: false, ...(o || {}) })} />;
    if (item.type === "ocr")
      return (
        <OcrFlow
          code={item.code}
          photo={item.photo}
          onClose={pop}
          onDone={(p, saved) => {
            haptic.success();
            openProduct(p.code, { product: p, replace: true });
            if (saved) toast(t("ocr.saved"));
          }}
        />
      );
    return null;
  };

  // Captures automatiques (version web de contrôle seulement) : on pilote l'app depuis le navigateur
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.__bayyin = { openProduct, setTab: changeTab, openCamera, gotoSettings, pop, openRankings: () => push({ type: "rankings" }), openBasket: () => push({ type: "basket" }), openShopList: () => push({ type: "shoplist" }), basketAdd, openPlaces: () => push({ type: "places" }), openCompare: (base) => push({ type: "compare", base }), openTool: (type, extra) => push({ type, ...(extra || {}) }), recipeDemo: (c) => injectChange(c), premium: (on) => { setPreview(on); if (on) push({ type: "premium" }); }, setSettings, tour: (n) => (n === null ? setTour(null) : startTour(n)), onboard: setOnboard };
  }

  // L'écran précédent reste monté sous celui du dessus : le retour est immédiat et garde la position.
  const visible = stack.slice(-2).filter((item, i, arr) => (item.type !== "camera" && item.type !== "aisle") || i === arr.length - 1);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style={(top && (top.type === "camera" || top.type === "aisle") && leaving !== top.key) || isDark() ? "light" : "dark"} />
      {/* Un écran est ouvert par-dessus : l'accueil ne reçoit plus aucun toucher. Sans cela, un toucher pendant
          le retour d'une fiche (l'écran du dessous n'est pas encore actif) traversait jusqu'à l'accueil et ouvrait
          la caméra ou la saisie du code. Réglage posé sur une View simple (voir Layer). */}
      <View key={getLang() + (isDark() ? "d" : "l") + textScale()} style={{ flex: 1 }} pointerEvents={stack.length ? "none" : "auto"}>
      <Animated.View style={[{ flex: 1 }, underStyle(swipeShared.dx, tabActive)]} importantForAccessibility={stack.length ? "no-hide-descendants" : "auto"} accessibilityElementsHidden={stack.length > 0}>
        <FadeIn key={tab} distance={0} style={{ flex: 1 }}>
          <InnerBackContext.Provider value={tabInner}><Guard key={tab}>{page}</Guard></InnerBackContext.Provider>
        </FadeIn>
        <TabBar tab={tab} onTab={(id) => { if (id === "scan" && tab === "scan") openCamera(); else changeTab(id); }} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "#000" }, underShade(swipeShared.dx, tabActive)]} />
      </Animated.View>
      </View>
      <ThemeVeil k={getLang() + (isDark() ? "d" : "l") + textScale()} />
      {visible.map((item) => {
        const isTop = item === top;
        return (
          <Layer
            key={item.key}
            kind={item.type}
            instant={!isTop}
            hidden={!isTop}
            under={!isTop && SLIDE.includes(top.type)}
            shared={swipeShared}
            inner={innerOf(item.key)}
            leaving={leaving === item.key}
            onGone={() => removeTop(item.key)}
            onBack={pop}
            onSwipeGone={() => removeSwiped(item.key)}
          >
            {renderScreen(item)}
          </Layer>
        );
      })}
      <Toast text={toastText} />
      {onboard ? <Onboarding onDone={() => setOnboard(false)} /> : null}
      {tour !== null ? <Tour start={tour} onDone={endTour} onScan={() => openCamera()} /> : null}
    </View>
  );
}

// Même vert que l'écran de démarrage du système (app.json → splash.backgroundColor), en clair comme en sombre
const SPLASH_GREEN = "#14805A";
// Fond de la fenêtre : vert au démarrage (app.json › backgroundColor, même vert que l'écran de démarrage,
// sinon Android montrait un flash blanc entre le démarrage système et l'animation), puis couleur du thème
// une fois l'animation finie (visible un instant quand le clavier s'ouvre, par exemple).
function rootBg() {
  try { require("expo-system-ui").setBackgroundColorAsync(C.bg); } catch { /* module absent : sans effet */ }
}
const SPLASH_ICON = require("../assets/splash-icon.png");
const SPLASH_BOX = 200; // taille de l'image du démarrage système (imageWidth par défaut)
const TILE = 120; // carré du logo une fois en place
const GLYPH_END = 0.44; // la lettre ب rétrécit jusqu'aux proportions du logo

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: SPLASH_GREEN, alignItems: "center", justifyContent: "center" }}>
      <Image source={SPLASH_ICON} style={{ width: SPLASH_BOX, height: SPLASH_BOX }} />
    </View>
  );
}

// Ouverture : on repart exactement de l'image du démarrage système (la lettre ب sur fond vert).
// La lettre se pose dans son carré, le cadre de scan se verrouille autour, une ligne de scan
// le balaie, le point doré « répond » (comme un verdict), et le nom s'écrit lettre par lettre.
// Puis l'ensemble s'avance légèrement en s'effaçant et l'accueil apparaît.
function SplashFade({ onDone, freeze }) {
  const intro = useRef(new Animated.Value(freeze ? freeze[0] : 0)).current;
  const out = useRef(new Animated.Value(freeze ? freeze[1] : 1)).current;
  useEffect(() => {
    if (freeze) return;
    if (!ms(1)) return onDone();
    const tick = setTimeout(() => haptic.light(), 640);
    Animated.sequence([
      Animated.timing(intro, { toValue: 1, duration: 980, easing: Easing.linear, useNativeDriver: true }),
      Animated.delay(160),
      Animated.timing(out, { toValue: 0, duration: 360, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(onDone);
    return () => clearTimeout(tick);
  }, []);
  const ease = Easing.out(Easing.cubic);
  const iv = (input, output, easing = ease) => intro.interpolate({ inputRange: input, outputRange: output, extrapolate: "clamp", easing });
  // Lettre : de la taille du démarrage système à celle du logo
  const glyph = { transform: [{ scale: iv([0, 0.42], [1, GLYPH_END], Easing.inOut(Easing.cubic)) }] };
  // Carré vert en dégradé qui apparaît derrière la lettre, avec un léger rebond
  const tile = {
    opacity: iv([0.06, 0.3], [0, 1]),
    transform: [{ scale: iv([0.06, 0.34, 0.46], [0.55, 1.05, 1], Easing.out(Easing.quad)) }],
  };
  // Halo lumineux derrière le logo
  const glow = { opacity: iv([0.1, 0.5, 1], [0, 0.55, 0.35]), transform: [{ scale: iv([0.1, 1], [0.6, 1.15]) }] };
  // Cadre de scan : les quatre coins viennent de l'extérieur et se verrouillent
  const lock = iv([0.22, 0.5], [34, 0], Easing.out(Easing.back(1.4)));
  const cornerOpacity = iv([0.22, 0.34, 0.62, 0.8], [0, 1, 1, 0.42]);
  const corner = (sx, sy) => ({
    opacity: cornerOpacity,
    transform: [{ translateX: Animated.multiply(lock, sx) }, { translateY: Animated.multiply(lock, sy) }],
  });
  // Ligne de scan qui balaie le carré de haut en bas
  const line = {
    opacity: iv([0.42, 0.47, 0.66, 0.7], [0, 1, 1, 0], Easing.linear),
    transform: [{ translateY: iv([0.42, 0.7], [-TILE / 2 + 8, TILE / 2 - 8], Easing.inOut(Easing.quad)) }],
  };
  // Le point doré répond : une onde dorée part de lui
  const pulse = (delay) => ({
    opacity: iv([0.64 + delay, 0.68 + delay, 0.98], [0, 0.9, 0], Easing.out(Easing.quad)),
    transform: [{ scale: iv([0.64 + delay, 0.98], [1, 4.2]) }],
  });
  const dotPop = { transform: [{ scale: iv([0.64, 0.7, 0.8], [1, 1.35, 1], Easing.inOut(Easing.quad)) }] };
  // Nom : lettre par lettre, puis le nom arabe
  const letters = "Bayyin".split("");
  const letter = (i) => {
    const s = 0.5 + i * 0.05;
    return { opacity: iv([s, s + 0.16], [0, 1]), transform: [{ translateY: iv([s, s + 0.2], [12, 0], Easing.out(Easing.back(1.6))) }] };
  };
  const arabic = { opacity: iv([0.78, 1], [0, 0.85]), transform: [{ translateY: iv([0.78, 1], [6, 0]) }] };
  const pattern = { opacity: iv([0.2, 1], [0, 1], Easing.linear) };
  // Sortie : tout s'avance légèrement et s'efface
  const stage = { transform: [{ scale: out.interpolate({ inputRange: [0, 1], outputRange: [1.12, 1] }) }] };
  // Position du point doré dans l'image du démarrage (centre ≈ 252, 369 sur 512)
  const dotX = SPLASH_BOX / 2 + (252 / 512 * SPLASH_BOX - SPLASH_BOX / 2) * GLYPH_END;
  const dotY = SPLASH_BOX / 2 + (369 / 512 * SPLASH_BOX - SPLASH_BOX / 2) * GLYPH_END;
  const C0 = (TILE - 2) / 2; // coins placés sur les bords du carré
  const arm = 22;
  const cornerBase = { position: "absolute", width: arm, height: arm, borderColor: "#fff" };
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_GREEN, opacity: out }]}>
      <Animated.View style={[StyleSheet.absoluteFill, pattern]}><Khatam opacity={0.07} /></Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }, stage]}>
        <View style={{ width: SPLASH_BOX, height: SPLASH_BOX, alignItems: "center", justifyContent: "center" }}>
          <Animated.View style={[{ position: "absolute", width: 260, height: 260 }, glow]}>
            <Svg width={260} height={260}>
              <Defs>
                <RadialGradient id="sg" cx="0.5" cy="0.5" r="0.5">
                  <Stop offset="0" stopColor="#7CF0BF" stopOpacity={0.55} />
                  <Stop offset="1" stopColor="#7CF0BF" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect width={260} height={260} fill="url(#sg)" />
            </Svg>
          </Animated.View>
          <Animated.View style={[{ position: "absolute", width: TILE, height: TILE, borderRadius: TILE * 0.225, overflow: "hidden", shadowColor: "#032A1C", shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 10 }, tile]}>
            <Svg width={TILE} height={TILE}>
              <Defs>
                <SvgLinearGradient id="st" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor="#1FA371" />
                  <Stop offset="0.55" stopColor="#14805A" />
                  <Stop offset="1" stopColor="#0B5A3F" />
                </SvgLinearGradient>
                <SvgLinearGradient id="sl" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#B9FFE0" stopOpacity={0} />
                  <Stop offset="0.5" stopColor="#B9FFE0" stopOpacity={0.45} />
                  <Stop offset="1" stopColor="#B9FFE0" stopOpacity={0} />
                </SvgLinearGradient>
              </Defs>
              <Rect width={TILE} height={TILE} fill="url(#st)" />
            </Svg>
            <Animated.View style={[{ position: "absolute", left: 0, right: 0, top: TILE / 2 - 14, height: 28 }, line]}>
              <Svg width={TILE} height={28}><Rect width={TILE} height={28} fill="url(#sl)" /></Svg>
              <View style={{ position: "absolute", left: 10, right: 10, top: 13, height: 2, borderRadius: 1, backgroundColor: "#fff" }} />
            </Animated.View>
          </Animated.View>
          <View style={{ position: "absolute", width: TILE + 2, height: TILE + 2 }}>
            <Animated.View style={[cornerBase, { left: 12, top: 12, borderLeftWidth: 3, borderTopWidth: 3, borderTopLeftRadius: 8 }, corner(-1, -1)]} />
            <Animated.View style={[cornerBase, { right: 12, top: 12, borderRightWidth: 3, borderTopWidth: 3, borderTopRightRadius: 8 }, corner(1, -1)]} />
            <Animated.View style={[cornerBase, { right: 12, bottom: 12, borderRightWidth: 3, borderBottomWidth: 3, borderBottomRightRadius: 8 }, corner(1, 1)]} />
            <Animated.View style={[cornerBase, { left: 12, bottom: 12, borderLeftWidth: 3, borderBottomWidth: 3, borderBottomLeftRadius: 8 }, corner(-1, 1)]} />
          </View>
          {[0, 0.08].map((d) => (
            <Animated.View key={d} style={[{ position: "absolute", left: dotX - 6, top: dotY - 6, width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: "#FFD27A" }, pulse(d)]} />
          ))}
          <Animated.View style={[{ position: "absolute", width: SPLASH_BOX, height: SPLASH_BOX }, glyph]}>
            <Image source={SPLASH_ICON} style={{ width: SPLASH_BOX, height: SPLASH_BOX }} />
            <Animated.View style={[{ position: "absolute", left: 252 / 512 * SPLASH_BOX - 12.5, top: 369 / 512 * SPLASH_BOX - 12.5, width: 25, height: 25, borderRadius: 12.5, backgroundColor: "#FFD27A" }, dotPop]} />
          </Animated.View>
        </View>
        <View style={{ position: "absolute", top: "50%", marginTop: TILE / 2 + 26, alignItems: "center" }}>
          <View style={{ flexDirection: "row" }}>
            {letters.map((ch, i) => (
              <Animated.Text key={i} style={[{ color: "#fff", fontSize: 30, fontWeight: "900", letterSpacing: 0.8 }, letter(i)]}>{ch}</Animated.Text>
            ))}
          </View>
          <Animated.Text style={[{ color: "#FFE3A3", fontSize: 17, fontWeight: "700", marginTop: 2 }, arabic]}>بيّن</Animated.Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [, setScheme] = useState(0);
  // Thème « automatique » : suit le passage du téléphone en mode sombre
  useEffect(() => {
    const sub = Appearance.addChangeListener(() => {
      const s = getSettings();
      applyTheme(s ? s.theme : "auto");
      setScheme((n) => n + 1);
    });
    return () => sub.remove();
  }, []);
  const [splash, setSplash] = useState(true);
  const [freeze, setFreeze] = useState(null); // captures : image fixe de l'animation [intro, sortie]
  if (typeof window !== "undefined") window.__bayyinSplash = (f) => { setFreeze(f || null); setSplash(!!f); };
  useEffect(() => {
    initStorage()
      .catch(() => {})
      .finally(() => {
        const s = getSettings();
        setLang(s ? s.lang : "fr");
        applyTheme(s ? s.theme : "auto");
        setTextSize(s ? s.textSize : "m");
        setReady(true);
      });
  }, []);
  const ok = ready && getSettings();
  return (
    <SafeAreaProvider>
      {/* le journal technique note chaque toucher reçu (sans jamais le prendre) */}
      <View style={{ flex: 1 }} onStartShouldSetResponderCapture={diagTouch}>
      {ok ? <Main /> : <Splash />}
      {ok && splash ? <SplashFade key={String(freeze)} freeze={freeze} onDone={() => { setSplash(false); rootBg(); }} /> : null}
      </View>
    </SafeAreaProvider>
  );
}
