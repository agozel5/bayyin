// Commerces halal autour de moi (OpenStreetMap) : position ou ville, rayon, catégories, carte et fiches.
import React, { useEffect, useRef, useState } from "react";
import { View, Pressable, TextInput, Linking, Platform, ActivityIndicator, Animated, Easing, LayoutAnimation, UIManager, Modal, ScrollView, PanResponder, useWindowDimensions } from "react-native";
import { Text } from "../components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavScroll } from "../components/NavBar";
import { Txt, Muted, Row, Skeleton } from "../components/ui";
import { Art, Glyph } from "../components/Art";
import { Chip, ChipRow, Segmented } from "../components/Controls";
import PlacesMap from "../components/PlacesMap";
import { C, R, dir, lift, STATUS_COLORS, SEV_COLORS } from "../theme";
import { t, tn, locale, getLang } from "../i18n";
import { haptic, ms } from "../motion";
import { fetchPlaces, livePlaces, geocode, directionsUrl, openState, RADII, CATEGORIES, HEALTH_CATEGORIES } from "../../../public/lib/places.js";
import { halalOn } from "../storage";
// Mode santé (verdict halal désactivé) : commerces bio, végétariens, primeurs et marchés au lieu des commerces halal
const HM = () => !halalOn();
const catName = (c, one) => (HEALTH_CATEGORIES.includes(c) && !CATEGORIES.includes(c) ? t(`mode.${one ? "cat" : "cats"}.${c}`) : t(`places.${one ? "cat" : "cats"}.${c}`));
const PT = (k) => t(HM() ? `mode.places_${k}` : `places.${k}`);
import { PLACE_ART } from "../../../public/lib/rank-art.js";

// Adresses venues d'OpenStreetMap (modifiable par tous) : seulement le web, le téléphone, l'e-mail et les plans
const open = (url) => { if (/^(https?:\/\/|tel:|mailto:|geo:|maps:)/i.test(String(url || "").trim())) Linking.openURL(url).catch(() => {}); };
const fmtDistance = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString(locale(), { maximumFractionDigits: m < 9950 ? 1 : 0 })} km`);

// Pictogrammes des actions (au trait)
const IC = {
  route: '<path d="M5 19l14-7L5 5l3 7z"/><path d="M8 12h6"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.2a11 11 0 0 0 6.3 6.3l1.2-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
  web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  expand: '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>',
};
// Fond doux de l'illustration, une teinte par catégorie
const CAT_TINT = { butcher: "#C2473C", restaurant: "#2F6FC0", grocery: "#1FA597", bakery: "#D08A2E", organic: "#3E9A4F", market: "#C9752E", other: "#7A6BC2" };
const soft = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");

// Bouton rond discret (appeler, site web)
function RoundBtn({ paths, label, onPress, primary }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="link" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
        backgroundColor: primary ? (pressed ? C.brandDark : C.brand) : (pressed ? C.tint2 : C.tint) })}>
      <Glyph paths={paths} size={18} color={primary ? "#fff" : C.fg} width={2} />
    </Pressable>
  );
}

// Une ligne de la liste, à la manière d'une appli de plans : nom, type et distance, état d'ouverture.
function PlaceRow({ p, selected, onSelect, last }) {
  const title = p.name || catName(p.cat, true);
  const ok = STATUS_COLORS.halal_certifie[0];
  const tint = CAT_TINT[p.cat] || CAT_TINT.other;
  const os = p.hours ? openState(p.hours) : null;
  const openTxt = os ? (os.open ? (os.until ? t("pl.open_until", { h: os.until }) : t("pl.open")) : (os.opens ? t("pl.opens_at", { h: os.opens }) : t("pl.closed"))) : null;
  const halalTxt = p.tag ? t(`mode.ptag.${p.tag}`) : t(p.halal === "only" ? "places.only" : "places.yes");
  return (
    <Pressable onPress={() => onSelect(p.id)} accessibilityRole="button" testID="place-card"
      style={({ pressed }) => ({ flexDirection: dir().row, gap: 12, paddingVertical: 13, paddingHorizontal: 14, backgroundColor: selected ? C.brandSoft : pressed ? C.tint : "transparent" })}>
      <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: soft(tint, 0.14), alignItems: "center", justifyContent: "center", marginTop: 2 }}>
        <Art xml={PLACE_ART[p.cat] || (p.tag ? PLACE_ART.grocery : null) || PLACE_ART.other} size={30} />
      </View>
      <View style={{ flex: 1, gap: 3, paddingBottom: last ? 0 : 0 }}>
        <Txt numberOfLines={2} style={{ fontWeight: "700", fontSize: 16, lineHeight: 21 }}>{title}</Txt>
        <Muted numberOfLines={1} style={{ fontSize: 13.5, lineHeight: 18 }}>{catName(p.cat, true)} · {fmtDistance(p.distance)}</Muted>
        <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={{ fontSize: 13.5, lineHeight: 18, textAlign: dir().ta }}>
          <Text style={{ color: ok, fontWeight: "700" }}>{halalTxt}</Text>
          {p.cert ? <Text style={{ color: C.muted }}>{"  ·  "}{t("places.cert", { c: p.cert })}</Text> : null}
          {openTxt ? <Text style={{ color: os.open ? ok : C.muted }}>{"  ·  "}{openTxt}</Text> : null}
        </Text>
        {p.address ? <Muted numberOfLines={1} style={{ fontSize: 13, lineHeight: 18 }}>{p.address}</Muted> : null}
        {p.hours && !os ? <Muted numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 17, writingDirection: "ltr" }}>{p.hours}</Muted> : null}
      </View>
      <View style={{ gap: 8, alignItems: "center" }}>
        <RoundBtn primary paths={IC.route} label={t("places.directions")} onPress={() => open(directionsUrl(p, Platform.OS === "ios"))} />
        {p.phone ? <RoundBtn paths={IC.phone} label={t("places.call")} onPress={() => open(`tel:${p.phone.replace(/[^\d+]/g, "")}`)} /> : null}
        {p.website ? <RoundBtn paths={IC.web} label={t("places.website")} onPress={() => open(/^https?:/.test(p.website) ? p.website : "https://" + p.website)} /> : null}
      </View>
    </Pressable>
  );
}


// Carte en plein écran : la carte entière, et la liste dans un panneau qu'on remonte du doigt
function FullMap({ visible, onClose, center, places, selected, onSelect, title, chips }) {
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const low = Math.round(H * 0.36), high = Math.round(H * 0.74);
  const h = useRef(new Animated.Value(low)).current;
  const cur = useRef(low);
  const snap = (to) => { cur.current = to; Animated.spring(h, { toValue: to, useNativeDriver: false, friction: 9, tension: 70 }).start(); };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
    onPanResponderMove: (_, g) => h.setValue(Math.max(low * 0.6, Math.min(high, cur.current - g.dy))),
    onPanResponderRelease: (_, g) => snap(g.vy < -0.3 || (g.vy <= 0.3 && cur.current - g.dy > (low + high) / 2) ? high : low),
  })).current;
  useEffect(() => { if (visible) { h.setValue(low); cur.current = low; } }, [visible]);
  const pick = (id) => { haptic.tap(); onSelect(id); snap(low); };
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: C.bg }}>
        <PlacesMap center={center} places={places} selected={selected} onSelect={onSelect} height={H} />
        <View style={{ position: "absolute", top: insets.top + 10, left: 14, right: 14, gap: 10 }}>
          <View style={{ flexDirection: dir().row, alignItems: "center", gap: 10 }}>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={t("sheet.back")} hitSlop={6}
              style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.surface, alignItems: "center", justifyContent: "center" }, lift()]}>
              <Glyph paths={IC.close} size={20} color={C.fg} width={2.2} />
            </Pressable>
            <View style={[{ flex: 1, height: 46, borderRadius: 23, backgroundColor: C.surface, justifyContent: "center", paddingHorizontal: 16 }, lift()]}>
              <Text numberOfLines={1} style={{ fontWeight: "800", fontSize: 15.5, color: C.fg, textAlign: dir().ta }}>{title}</Text>
            </View>
          </View>
          {chips}
        </View>
        <Animated.View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: h, backgroundColor: C.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: "hidden" }, lift()]}>
          <View {...pan.panHandlers} style={{ paddingTop: 8, paddingBottom: 10, paddingHorizontal: 18 }}>
            <Pressable onPress={() => snap(cur.current === low ? high : low)} accessibilityRole="button" hitSlop={10} style={{ alignSelf: "center", paddingVertical: 4, paddingHorizontal: 20 }}>
              <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: C.line }} />
            </Pressable>
            <Txt style={{ fontSize: 18, fontWeight: "800", marginTop: 6 }}>{tn(HM() ? "mode.places_found_short" : "places.found_short", places.length)}</Txt>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}>
            {places.slice(0, 80).map((p, i) => {
              const os = p.hours ? openState(p.hours) : null;
              const ok = STATUS_COLORS.halal_certifie[0];
              const tint = CAT_TINT[p.cat] || CAT_TINT.other;
              return (
                <Pressable key={p.id} onPress={() => pick(p.id)} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 12, paddingVertical: 11, paddingHorizontal: 18, borderTopWidth: 1, borderTopColor: C.line, backgroundColor: selected === p.id ? C.brandSoft : pressed ? C.tint : "transparent" })}>
                  <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: soft(tint, 0.14), alignItems: "center", justifyContent: "center" }}>
                    <Art xml={PLACE_ART[p.cat] || (p.tag ? PLACE_ART.grocery : null) || PLACE_ART.other} size={28} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt numberOfLines={1} style={{ fontWeight: "700", fontSize: 16 }}>{p.name || catName(p.cat, true)}</Txt>
                    <Text numberOfLines={1} style={{ fontSize: 13.5, color: C.muted, textAlign: dir().ta }}>
                      {catName(p.cat, true)} · {fmtDistance(p.distance)}
                      {os ? <Text style={{ color: os.open ? ok : C.muted }}>{" · "}{t(os.open ? "pl.open" : "pl.closed")}</Text> : null}
                    </Text>
                  </View>
                  <RoundBtn primary paths={IC.route} label={t("places.directions")} onPress={() => open(directionsUrl(p, Platform.OS === "ios"))} />
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

// Apparition douce (fondu et léger zoom), rejouée à chaque nouvelle recherche
function Appear({ children, delay = 0 }) {
  const v = useRef(new Animated.Value(ms(1) ? 0 : 1)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: ms(420), delay: ms(delay), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}
const smooth = () => { if (ms(1)) LayoutAnimation.configureNext(LayoutAnimation.create(ms(300), "easeInEaseOut", "opacity")); };
if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) UIManager.setLayoutAnimationEnabledExperimental(true);

export default function PlacesScreen({ onClose }) {
  const insets = useSafeAreaInsets();
  const [st, setSt] = useState({ center: null, label: "", radius: 3000, cat: "all", list: [], loading: false, error: "", selected: null });
  const [q, setQ] = useState("");
  const [full, setFull] = useState(false); // carte en plein écran
  const job = useRef(0);
  const set = (patch) => setSt((s) => ({ ...s, ...patch }));

  const search = async (lat, lon, label, radius = st.radius) => {
    const n = ++job.current;
    smooth(); // l'accueil se replie en douceur, les résultats apparaissent en fondu
    set({ center: { lat, lon }, label, radius, loading: true, error: "", selected: null, cat: "all" });
    let res = null;
    try {
      res = await fetchPlaces(lat, lon, radius, HM() ? "health" : "halal");
      if (n !== job.current) return;
      set({ list: res.list, loading: false });
    } catch {
      if (n !== job.current) return;
      return set({ list: [], loading: false, error: t("places.error") });
    }
    // Rien dans les données de la semaine : on vérifie quand même en direct
    if (res && res.source === "local" && !res.list.length) {
      try { const fresh = await livePlaces(lat, lon, radius); if (n === job.current && fresh.list.length) set({ list: fresh.list }); } catch { /* résultat local gardé */ }
    }
  };
  const locate = async () => {
    haptic.tap();
    set({ loading: true, error: "" });
    try {
      if (typeof window !== "undefined" && window.__bayyinPlacesAt) { const c = window.__bayyinPlacesAt; return search(c.lat, c.lon, t("places.around_me")); } // captures (web)
      const Location = require("expo-location");
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) return set({ loading: false, error: t("places.geo_denied") });
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      search(pos.coords.latitude, pos.coords.longitude, t("places.around_me"));
    } catch {
      set({ loading: false, error: t("places.geo_error") });
    }
  };
  const city = async () => {
    const text = q.trim();
    if (!text) return;
    set({ loading: true, error: "" });
    try {
      const g = await geocode(text, getLang());
      if (!g) return set({ loading: false, error: t("places.city_error", { q: text }) });
      search(g.lat, g.lon, text);
    } catch {
      set({ loading: false, error: t("places.error") });
    }
  };
  // Un commerce touché dans la liste : on remonte en douceur jusqu'à la carte, qui vole vers lui
  const scroller = useRef(null);
  const mapY = useRef(0); // position de la carte dans le bloc des résultats
  const mapOff = useRef(0); // position du bloc des résultats dans la page
  const pickFromList = (id) => {
    haptic.tap();
    set({ selected: id });
    if (scroller.current) scroller.current.scrollTo({ y: Math.max(0, mapOff.current + mapY.current - (insets.top + 44 + 12)), animated: true }); // la carte entière, sous la barre de titre
  };
  if (typeof window !== "undefined") { window.__bayyinPlacesLocate = locate; window.__bayyinPlacesPick = (i) => vis[i] && pickFromList(vis[i].id); }

  const CATS = HM() ? HEALTH_CATEGORIES : CATEGORIES;
  const counts = Object.fromEntries(CATS.map((c) => [c, st.list.filter((p) => p.cat === c).length]));
  const vis = st.list.filter((p) => st.cat === "all" || p.cat === st.cat);
  const aroundMe = st.center && st.label === t("places.around_me");
  const sep = <View style={{ height: 1, backgroundColor: C.line, marginStart: 66 }} />;
  const ready = st.center && !st.loading && !st.error;
  return (
    <NavScroll title={PT("title")} scrollRef={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 14 }}>
      <Row gap={6}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ padding: 4, transform: [{ scaleX: dir().rtl ? -1 : 1 }] }}>
          <Glyph paths='<path d="M15 5l-7 7 7 7"/>' size={24} color={C.fg} width={2.2} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={2} style={{ flex: 1, fontSize: 26, fontWeight: "900", letterSpacing: -0.6, color: C.fg, textAlign: dir().ta }}>{PT("title")}</Text>
      </Row>
      {!st.center ? <Muted style={{ fontSize: 15, lineHeight: 21 }}>{PT("intro")}</Muted> : null}

      {/* Deux façons de chercher, regroupées comme dans les réglages du téléphone */}
      <View style={{ borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
        <Pressable onPress={locate} disabled={st.loading} accessibilityRole="button" accessibilityLabel={t("places.locate")}
          style={({ pressed }) => ({ flexDirection: dir().row, alignItems: "center", gap: 12, paddingHorizontal: 14, height: 56, backgroundColor: pressed ? C.tint : "transparent" })}>
          <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" }}>
            <Glyph paths={IC.locate} size={18} color="#fff" width={2.2} />
          </View>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: "700", color: C.brand, textAlign: dir().ta }}>{t("places.locate")}</Text>
          {st.loading && !q.trim() ? <ActivityIndicator color={C.brand} /> : aroundMe ? <Glyph name="check" size={18} color={C.brand} /> : null}
        </Pressable>
        <View style={{ height: 1, backgroundColor: C.line, marginStart: 58 }} />
        <View style={{ flexDirection: dir().row, alignItems: "center", gap: 12, paddingHorizontal: 14, height: 56 }}>
          <View style={{ width: 32, alignItems: "center" }}><Glyph paths='<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>' size={19} color={C.muted} /></View>
          <TextInput value={q} onChangeText={setQ} onSubmitEditing={city} placeholder={t("places.city_ph")} placeholderTextColor={C.faint} returnKeyType="search"
            style={{ flex: 1, height: 56, fontSize: 16, color: C.fg, textAlign: dir().ta }} />
          {q.trim() ? (st.loading ? <ActivityIndicator color={C.brand} /> : <Pressable onPress={city} hitSlop={8} accessibilityRole="button"><Text style={{ color: C.brand, fontWeight: "800" }}>{t("places.city_go")}</Text></Pressable>) : null}
        </View>
      </View>
      <Segmented items={RADII.map((r) => [r, `${r / 1000} km`])} value={st.radius}
        onChange={(r) => (st.center ? search(st.center.lat, st.center.lon, st.label, r) : set({ radius: r }))} />

      {st.error ? (
        <View style={{ padding: 14, borderRadius: 14, backgroundColor: STATUS_COLORS.mashbouh[1] }}>
          <Txt style={{ color: STATUS_COLORS.mashbouh[0], fontWeight: "700" }}>{st.error}</Txt>
        </View>
      ) : null}

      {st.center ? (
        <View onLayout={(e) => { mapOff.current = e.nativeEvent.layout.y; }}>
        <Appear key={`${st.center.lat},${st.center.lon}`}>
          <View style={{ gap: 14 }}>
            {ready ? <Txt style={{ fontSize: 17, fontWeight: "800", lineHeight: 23, letterSpacing: -0.2 }}>{tn(HM() ? "mode.places_found" : "places.found", vis.length, { where: st.label, r: st.radius / 1000 })}</Txt> : null}
            {st.list.length ? (
              <ChipRow>
                {["all", ...CATS.filter((c) => counts[c])].map((c) => (
                  <Chip key={c} text={c === "all" ? t("places.all") : catName(c)} n={c === "all" ? st.list.length : counts[c]} on={st.cat === c} onPress={() => { smooth(); set({ cat: c, selected: null }); }} />
                ))}
              </ChipRow>
            ) : null}
            <View onLayout={(e) => { mapY.current = e.nativeEvent.layout.y; }} style={{ borderRadius: 16, overflow: "hidden", borderWidth: 1, borderColor: C.line }}>
              <View testID="places-map"><PlacesMap center={st.center} places={vis} selected={st.selected} onSelect={(id) => set({ selected: id })} height={320} /></View>
              {vis.length ? (
                <Pressable onPress={() => { haptic.tap(); setFull(true); }} accessibilityRole="button" accessibilityLabel={t("places.fullscreen")} hitSlop={6}
                  style={({ pressed }) => [{ position: "absolute", top: 10, [dir().rtl ? "left" : "right"]: 10, width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.tint2 : C.surface }, lift()]}>
                  <Glyph paths={IC.expand} size={18} color={C.fg} width={2.2} />
                </Pressable>
              ) : null}
            </View>
            {st.loading && !st.list.length ? <Skeleton height={220} radius={16} /> : null}
            {ready && !vis.length ? (
              <View style={{ alignItems: "center", gap: 6, padding: 20, borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line }}>
                <Txt style={{ fontWeight: "800" }}>{PT("empty_t")}</Txt>
                <Muted style={{ textAlign: "center" }}>{t("places.empty_p")}</Muted>
              </View>
            ) : null}
            {vis.length ? (
              <View style={{ borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, overflow: "hidden" }}>
                {vis.slice(0, 80).map((p, i, a) => (
                  <React.Fragment key={p.id}>
                    {i ? sep : null}
                    <PlaceRow p={p} selected={st.selected === p.id} onSelect={pickFromList} last={i === a.length - 1} />
                  </React.Fragment>
                ))}
              </View>
            ) : null}
            <Muted style={{ fontSize: 12.5, lineHeight: 18, textAlign: "center" }}>{PT("note")}</Muted>
          </View>
        </Appear>
        </View>
      ) : null}
      {st.center ? (
        <FullMap visible={full} onClose={() => setFull(false)} center={st.center} places={vis} selected={st.selected} onSelect={(id) => set({ selected: id })}
          title={aroundMe ? PT("title") : st.label} chips={st.list.length ? (
                <ChipRow>
                  {["all", ...CATS.filter((c) => counts[c])].map((c) => (
                    <Chip key={c} text={c === "all" ? t("places.all") : catName(c)} n={c === "all" ? st.list.length : counts[c]} on={st.cat === c} onPress={() => { smooth(); set({ cat: c, selected: null }); }} />
                  ))}
                </ChipRow>
              ) : null} />
      ) : null}
    </NavScroll>
  );
}
