// Commerces halal autour de moi (OpenStreetMap) : position ou ville, rayon, catégories, carte et fiches.
import React, { useRef, useState } from "react";
import { View, ScrollView, Pressable, TextInput, Linking, Platform, ActivityIndicator } from "react-native";
import { Text } from "../components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { NavScroll } from "../components/NavBar";
import { Txt, Muted, Row, Skeleton } from "../components/ui";
import { Art, Glyph } from "../components/Art";
import { Chip, ChipRow, Segmented } from "../components/Controls";
import PlacesMap from "../components/PlacesMap";
import { C, R, dir, lift, STATUS_COLORS, SEV_COLORS } from "../theme";
import { t, tn, locale, getLang } from "../i18n";
import { haptic } from "../motion";
import { fetchPlaces, livePlaces, geocode, directionsUrl, osmUrl, openState, RADII, CATEGORIES, HEALTH_CATEGORIES } from "../../../public/lib/places.js";
import { halalOn } from "../storage";
// Mode santé (verdict halal désactivé) : commerces bio, végétariens, primeurs et marchés au lieu des commerces halal
const HM = () => !halalOn();
const catName = (c, one) => (HEALTH_CATEGORIES.includes(c) && !CATEGORIES.includes(c) ? t(`mode.${one ? "cat" : "cats"}.${c}`) : t(`places.${one ? "cat" : "cats"}.${c}`));
const PT = (k) => t(HM() ? `mode.places_${k}` : `places.${k}`);
import { PLACE_ART } from "../../../public/lib/rank-art.js";
import { mascot } from "../../../public/lib/mascot.js";

// Adresses venues d'OpenStreetMap (modifiable par tous) : seulement le web, le téléphone, l'e-mail et les plans
const open = (url) => { if (/^(https?:\/\/|tel:|mailto:|geo:|maps:)/i.test(String(url || "").trim())) Linking.openURL(url).catch(() => {}); };
const fmtDistance = (m) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toLocaleString(locale(), { maximumFractionDigits: m < 9950 ? 1 : 0 })} km`);

// Pictogrammes des actions (au trait)
const IC = {
  route: '<path d="M5 19l14-7L5 5l3 7z"/><path d="M8 12h6"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.2a11 11 0 0 0 6.3 6.3l1.2-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
  web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5s1.1-5.9 3.6-8.5z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  locate: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>',
};
// Fond doux de l'illustration, une teinte par catégorie
const CAT_TINT = { butcher: "#C2473C", restaurant: "#2F6FC0", grocery: "#1FA597", bakery: "#D08A2E", organic: "#3E9A4F", market: "#C9752E", other: "#7A6BC2" };
const soft = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, "0");

function IconBtn({ paths, label, onPress }) {
  return (
    <Pressable onPress={() => { haptic.tap(); onPress(); }} accessibilityRole="link" accessibilityLabel={label} hitSlop={4}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.tint2 : C.tint })}>
      <Glyph paths={paths} size={19} color={C.fg} width={1.9} />
    </Pressable>
  );
}
function Pill({ fg, bg, text, dot, icon }) {
  return (
    <View style={{ flexDirection: dir().row, alignItems: "center", gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, backgroundColor: bg }}>
      {dot ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: fg }} /> : null}
      {icon ? <Glyph paths={icon} size={13} color={fg} width={2.2} /> : null}
      <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: "800", color: fg }}>{text}</Text>
    </View>
  );
}

function PlaceCard({ p, selected, onSelect }) {
  const title = p.name || catName(p.cat, true);
  const [fg, bg] = STATUS_COLORS[p.halal === "only" || p.tag === "vegan" || p.tag === "organic" ? "halal_certifie" : "halal_probable"];
  const tint = CAT_TINT[p.cat] || CAT_TINT.other;
  const os = p.hours ? openState(p.hours) : null;
  const openTxt = os ? (os.open ? (os.until ? t("pl.open_until", { h: os.until }) : t("pl.open")) : (os.opens ? t("pl.opens_at", { h: os.opens }) : t("pl.closed"))) : null;
  return (
    <Pressable onPress={() => onSelect(p.id)} accessibilityRole="button" testID="place-card"
      style={({ pressed }) => [{ gap: 12, padding: 14, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1.5, borderColor: selected ? C.brand : C.line, transform: [{ scale: pressed ? 0.985 : 1 }] }, lift()]}>
      <View style={{ flexDirection: dir().row, gap: 12, alignItems: "center" }}>
        <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: soft(tint, 0.16), alignItems: "center", justifyContent: "center" }}>
          <Art xml={PLACE_ART[p.cat] || (p.tag ? PLACE_ART.grocery : null) || PLACE_ART.other} size={36} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt numberOfLines={2} style={{ fontWeight: "800", fontSize: 16.5, letterSpacing: -0.2 }}>{title}</Txt>
          <Muted numberOfLines={1} style={{ fontSize: 13.5 }}>{catName(p.cat, true)}</Muted>
        </View>
        <View style={{ alignItems: "center", paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: C.tint }}>
          <Text style={{ fontSize: 14, fontWeight: "800", color: C.fg }}>{fmtDistance(p.distance)}</Text>
        </View>
      </View>
      <View style={{ flexDirection: dir().row, flexWrap: "wrap", gap: 6 }}>
        <Pill fg={fg} bg={bg} dot text={p.tag ? t(`mode.ptag.${p.tag}`) : t(p.halal === "only" ? "places.only" : "places.yes")} />
        {openTxt ? <Pill fg={os.open ? STATUS_COLORS.halal_certifie[0] : C.muted} bg={os.open ? STATUS_COLORS.halal_certifie[1] : C.tint} icon={IC.clock} text={openTxt} /> : null}
        {p.cert ? <Pill fg={SEV_COLORS.info[0]} bg={SEV_COLORS.info[1]} text={t("places.cert", { c: p.cert })} /> : null}
      </View>
      {p.address || (p.hours && !os) ? (
        <View style={{ gap: 4 }}>
          {p.address ? <Row gap={6}><Glyph paths={IC.pin} size={15} color={C.muted} /><Muted numberOfLines={2} style={{ flex: 1, fontSize: 13.5 }}>{p.address}</Muted></Row> : null}
          {p.hours && !os ? <Row gap={6}><Glyph paths={IC.clock} size={15} color={C.muted} /><Muted numberOfLines={2} style={{ flex: 1, fontSize: 13, writingDirection: "ltr" }}>{p.hours}</Muted></Row> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 8 }}>
        <Pressable onPress={() => { haptic.tap(); open(directionsUrl(p, Platform.OS === "ios")); }} accessibilityRole="link"
          style={({ pressed }) => ({ flex: 1, flexDirection: dir().row, alignItems: "center", justifyContent: "center", gap: 8, height: 42, borderRadius: 21, backgroundColor: pressed ? C.brandDark : C.brand })}>
          <Glyph paths={IC.route} size={17} color="#fff" width={2.1} />
          <Text numberOfLines={1} style={{ color: "#fff", fontWeight: "800", fontSize: 14.5 }}>{t("places.directions")}</Text>
        </Pressable>
        {p.phone ? <IconBtn paths={IC.phone} label={t("places.call")} onPress={() => open(`tel:${p.phone.replace(/[^\d+]/g, "")}`)} /> : null}
        {p.website ? <IconBtn paths={IC.web} label={t("places.website")} onPress={() => open(/^https?:/.test(p.website) ? p.website : "https://" + p.website)} /> : null}
        <IconBtn paths={IC.edit} label={t("places.osm")} onPress={() => open(osmUrl(p))} />
      </View>
    </Pressable>
  );
}

export default function PlacesScreen({ onClose }) {
  const insets = useSafeAreaInsets();
  const [st, setSt] = useState({ center: null, label: "", radius: 3000, cat: "all", list: [], loading: false, error: "", selected: null });
  const [q, setQ] = useState("");
  const job = useRef(0);
  const set = (patch) => setSt((s) => ({ ...s, ...patch }));

  const search = async (lat, lon, label, radius = st.radius) => {
    const n = ++job.current;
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
  const mapY = useRef(0);
  const pickFromList = (id) => {
    haptic.tap();
    set({ selected: id });
    if (scroller.current) scroller.current.scrollTo({ y: Math.max(0, mapY.current - (insets.top + 44 + 12)), animated: true }); // la carte entière, sous la barre de titre
  };
  if (typeof window !== "undefined") { window.__bayyinPlacesLocate = locate; window.__bayyinPlacesPick = (i) => vis[i] && pickFromList(vis[i].id); }

  const CATS = HM() ? HEALTH_CATEGORIES : CATEGORIES;
  const counts = Object.fromEntries(CATS.map((c) => [c, st.list.filter((p) => p.cat === c).length]));
  const vis = st.list.filter((p) => st.cat === "all" || p.cat === st.cat);
  const searchBox = (
    <View style={{ flexDirection: dir().row, alignItems: "center", gap: 10 }}>
      <View style={[{ flex: 1, flexDirection: dir().row, alignItems: "center", gap: 8, paddingHorizontal: 14, height: 50, borderRadius: 25, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line }, lift()]}>
        <Glyph paths='<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>' size={18} color={C.muted} />
        <TextInput value={q} onChangeText={setQ} onSubmitEditing={city} placeholder={t("places.city_ph")} placeholderTextColor={C.faint} returnKeyType="search"
          style={{ flex: 1, height: 50, fontSize: 15.5, color: C.fg, textAlign: dir().ta }} />
        {q.trim() ? <Pressable onPress={city} hitSlop={8} accessibilityRole="button"><Text style={{ color: C.brand, fontWeight: "800" }}>{t("places.city_go")}</Text></Pressable> : null}
      </View>
      {st.center ? (
        <Pressable onPress={locate} disabled={st.loading} accessibilityRole="button" accessibilityLabel={t("places.locate")}
          style={({ pressed }) => ({ width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? C.brandDark : C.brand, opacity: st.loading ? 0.7 : 1 })}>
          {st.loading ? <ActivityIndicator color="#fff" /> : <Glyph paths={IC.locate} size={22} color="#fff" width={2.2} />}
        </Pressable>
      ) : null}
    </View>
  );
  return (
    <NavScroll title={PT("title")} scrollRef={scroller} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 18, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 40, gap: 14 }}>
      <Row gap={6}>
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ padding: 4, transform: [{ scaleX: dir().rtl ? -1 : 1 }] }}>
          <Glyph paths='<path d="M15 5l-7 7 7 7"/>' size={24} color={C.fg} width={2.2} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={2} style={{ flex: 1, fontSize: 26, fontWeight: "900", letterSpacing: -0.6, color: C.fg, textAlign: dir().ta }}>{PT("title")}</Text>
      </Row>

      {!st.center ? (
        // Premier écran : grande carte d'accueil avec la mascotte et le bouton principal
        <View style={[{ alignItems: "center", gap: 14, paddingVertical: 24, paddingHorizontal: 20, borderRadius: 26, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line }, lift()]}>
          <View style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: C.brandSoft, alignItems: "center", justifyContent: "center" }}>
            <Art xml={mascot("search", { size: 100 })} size={100} />
          </View>
          <Muted style={{ textAlign: "center", fontSize: 15, lineHeight: 21 }}>{PT("intro")}</Muted>
          <Pressable onPress={locate} disabled={st.loading} accessibilityRole="button"
            style={({ pressed }) => ({ alignSelf: "stretch", flexDirection: dir().row, alignItems: "center", justifyContent: "center", gap: 10, height: 54, borderRadius: 27, backgroundColor: pressed ? C.brandDark : C.brand, opacity: st.loading ? 0.7 : 1 })}>
            {st.loading ? <ActivityIndicator color="#fff" /> : <Glyph paths={IC.locate} size={20} color="#fff" width={2.2} />}
            <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{t("places.locate")}</Text>
          </Pressable>
        </View>
      ) : null}
      {searchBox}
      <Segmented items={RADII.map((r) => [r, `${r / 1000} km`])} value={st.radius}
        onChange={(r) => (st.center ? search(st.center.lat, st.center.lon, st.label, r) : set({ radius: r }))} />

      {st.error ? (
        <View style={{ padding: 14, borderRadius: 16, backgroundColor: STATUS_COLORS.mashbouh[1] }}>
          <Txt style={{ color: STATUS_COLORS.mashbouh[0], fontWeight: "700" }}>{st.error}</Txt>
        </View>
      ) : null}

      {st.center && !st.loading && !st.error ? <Txt style={{ fontSize: 17, fontWeight: "800", lineHeight: 23, letterSpacing: -0.2 }}>{tn(HM() ? "mode.places_found" : "places.found", vis.length, { where: st.label, r: st.radius / 1000 })}</Txt> : null}
      {st.list.length ? (
        <ChipRow>
          {["all", ...CATS.filter((c) => counts[c])].map((c) => (
            <Chip key={c} text={c === "all" ? t("places.all") : catName(c)} n={c === "all" ? st.list.length : counts[c]} on={st.cat === c} onPress={() => set({ cat: c, selected: null })} />
          ))}
        </ChipRow>
      ) : null}
      {st.center ? (
        <View onLayout={(e) => { mapY.current = e.nativeEvent.layout.y; }} style={[{ borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: C.line }, lift()]}>
          <View testID="places-map"><PlacesMap center={st.center} places={vis} selected={st.selected} onSelect={(id) => set({ selected: id })} height={340} /></View>
        </View>
      ) : null}

      {st.loading && !st.list.length ? [0, 1, 2].map((i) => <Skeleton key={i} height={150} radius={22} />) : null}
      {st.center && !st.loading && !st.error && !vis.length ? (
        <View style={{ alignItems: "center", gap: 6, padding: 20, borderRadius: 22, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line }}>
          <Txt style={{ fontWeight: "800" }}>{PT("empty_t")}</Txt>
          <Muted style={{ textAlign: "center" }}>{t("places.empty_p")}</Muted>
        </View>
      ) : null}
      {vis.slice(0, 80).map((p) => <PlaceCard key={p.id} p={p} selected={st.selected === p.id} onSelect={pickFromList} />)}
      {st.center ? (
        <View style={{ gap: 8, paddingTop: 4 }}>
          <Muted style={{ fontSize: 12.5, lineHeight: 18, textAlign: "center" }}>{PT("note")}</Muted>
          <Pressable onPress={() => open("https://www.openstreetmap.org/edit")} accessibilityRole="link" style={{ alignSelf: "center" }}><Text style={{ color: C.brand, fontWeight: "800" }}>{t("places.add")} ↗</Text></Pressable>
        </View>
      ) : null}
    </NavScroll>
  );
}
