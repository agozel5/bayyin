// Carte OpenStreetMap (Leaflet) dans une WebView : aucune clé de service nécessaire.
import React, { useMemo, useRef, useEffect, useState } from "react";
import { Text } from "./Text";
import { t } from "../i18n";
import { View, Platform, Pressable, PanResponder, StyleSheet, Animated, Easing } from "react-native";
import { Image as TileImage } from "expo-image";
import { Glyph } from "./Art";
import { ms, haptic } from "../motion";
import SafeWebView, { safeJson, PAGE_BASE } from "./SafeWebView";
import { C, R, isDark } from "../theme";

// Mêmes épingles que le site : couleur selon le halal, pictogramme selon le type de commerce
const PIN = () => (isDark() ? { only: "#4FBF80", yes: "#72B783" } : { only: "#169B57", yes: "#3E8A49" });
const ICON = {
  butcher: '<path d="M14.5 4.2c3 .6 5.3 3.4 4.9 6.6-.5 3.6-4 6.4-7.9 6.2l-3.1 3.1a1.6 1.6 0 1 1-2.3-2.3l3.1-3.1c-.4-3.4 1.4-7 4.4-8.9.3-.2.6-.4.9-.6z"/><circle cx="14.6" cy="10.4" r="1.6"/>',
  restaurant: '<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16.5 3C14.8 3 13.5 5 13.5 8s1.3 4 3 4v9"/>',
  grocery: '<path d="M3.5 5.5h2.2l2 10.5h9.5l2.2-7.5H6.6"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="16.5" cy="19.5" r="1.3"/>',
  bakery: '<path d="M4 15c0-4.4 3.6-8 8-8s8 3.6 8 8v2H4z"/><path d="M9 9.5l1 5M15 9.5l-1 5M12 8v6.5"/>',
  other: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
};
// Empreintes de Leaflet 1.9.4 : le fichier est refusé s'il a été modifié sur le serveur (intégrité des sous-ressources)
export const LEAFLET_JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo= sha256-hdRVtFIkFfa63EKg59F8kZ0QA0fWuJWL0Nxzj97NbVA=";
export const LEAFLET_CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const html = (center, places, dark) => `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css" integrity="${LEAFLET_CSS_SRI}" crossorigin="anonymous">
<style>html,body,#m{margin:0;height:100%;background:${dark ? "#1B231E" : "#E8EEE9"}}
.pin{width:34px;height:34px;box-sizing:border-box;border-radius:50% 50% 50% 6px;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;color:#fff;border:2.5px solid #fff;box-shadow:0 3px 8px rgba(0,0,0,.3);transition:transform .2s}
.pin svg{width:17px;height:17px;transform:rotate(45deg);fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.pin.sel{background:${dark ? "#0B5139" : "#0B5139"}!important;transform:rotate(-45deg) scale(1.15)}
.hop .pin.sel{animation:hop .6s cubic-bezier(.3,1.4,.5,1)}
@keyframes hop{0%{transform:rotate(-45deg) scale(1.15)}40%{transform:translateY(-12px) rotate(-45deg) scale(1.32)}100%{transform:rotate(-45deg) scale(1.15)}}
.me{width:18px;height:18px;box-sizing:border-box;border-radius:50%;background:#2F7BF5;border:3px solid #fff;box-shadow:0 0 0 6px rgba(47,123,245,.25)}
.leaflet-control-attribution{font-size:10px}
${dark ? ".leaflet-tile-pane{filter:brightness(.6) invert(1) contrast(3) hue-rotate(200deg) saturate(.3) brightness(.7)}.leaflet-bar a{background:#1B241F;color:#E8EEEA;border-color:#28332D}" : ""}</style></head><body><div id="m"></div>
<script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js" integrity="${LEAFLET_JS_SRI}" crossorigin="anonymous"></script>
<script>
const C=${safeJson(center)},P=${safeJson(places)};
const send=(o)=>window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(JSON.stringify(o));
const m=L.map("m",{zoomControl:false}).setView([C.lat,C.lon],14);
L.control.zoom({position:"bottomright"}).addTo(m);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(m);
L.marker([C.lat,C.lon],{icon:L.divIcon({className:"",html:'<div class="me"></div>',iconSize:[18,18]}),interactive:false}).addTo(m);
const pts=[[C.lat,C.lon]];
const marks={};
const pin=(p,sel)=>L.divIcon({className:"",html:'<div class="pin'+(sel?' sel':'')+'" style="background:'+p.c+'"><svg viewBox="0 0 24 24">'+p.i+'</svg></div>',iconSize:[34,34],iconAnchor:[17,32]});
let cur=null;
P.forEach(p=>{const k=L.marker([p.lat,p.lon],{icon:pin(p,false),title:p.n||""}).addTo(m);
 k.on("click",()=>send({id:p.id}));marks[p.id]=k;pts.push([p.lat,p.lon]);});
if(pts.length>1)m.fitBounds(pts.slice(0,40),{padding:[28,28],maxZoom:16});
window.focusPlace=(id)=>{const p=P.find(x=>x.id===id);if(!p)return;if(cur&&marks[cur])marks[cur].setIcon(pin(P.find(x=>x.id===cur),false));cur=id;marks[id].setIcon(pin(p,true));marks[id].setZIndexOffset(1000);m.flyTo([p.lat,p.lon],Math.max(m.getZoom(),16),{duration:0.9});m.once("moveend",()=>{const el=marks[id].getElement&&marks[id].getElement();if(el){el.classList.remove("hop");void el.offsetWidth;el.classList.add("hop");}});};
</script></body></html>`;

// ——— Android : carte dessinée sans WebView ———
// Sur Android, la carte Leaflet dans une WebView laissait toute la page blanche sur certains téléphones.
// Ici, la même carte OpenStreetMap est composée de tuiles d'image et d'épingles natives : aucun moteur web.
const TILE = 256;
// En-têtes exigés par OpenStreetMap : une app doit se nommer (sans eux, les serveurs renvoient « Access blocked »).
// expo-image les envoie vraiment sur Android (le composant Image de React Native ne les transmettait pas).
const OSM_HEADERS = { "User-Agent": "Bayyin/1.0 (+https://agozel5.github.io/bayyin/; contact via site)", Referer: "https://agozel5.github.io/bayyin/" };
const worldX = (lon, z) => ((lon + 180) / 360) * TILE * 2 ** z;
const worldY = (lat, z) => {
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z;
};
function fitZoom(pts, w, h) {
  for (let z = 16; z >= 3; z--) {
    const xs = pts.map((p) => worldX(p.lon, z)), ys = pts.map((p) => worldY(p.lat, z));
    if (Math.max(...xs) - Math.min(...xs) <= w - 70 && Math.max(...ys) - Math.min(...ys) <= h - 80) return z;
  }
  return 3;
}

function NativeMap({ center, places, selected, onSelect, height }) {
  const [w, setW] = useState(0);
  const pts = useMemo(() => [center, ...places.slice(0, 40)], [center.lat, center.lon, places.map((p) => p.id).join(",")]);
  const [view, setView] = useState(null); // { z, cx, cy } : centre en pixels du monde au zoom z
  useEffect(() => {
    if (!w) return;
    const z = fitZoom(pts, w, height);
    const xs = pts.map((p) => worldX(p.lon, z)), ys = pts.map((p) => worldY(p.lat, z));
    setView({ z, cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 });
  }, [w, pts]);
  const viewRef = useRef(view); viewRef.current = view;
  const tween = useRef(0);
  // Déplacement en douceur vers un point (comme la carte de l'iPhone) : zoom ajusté, puis glissement du centre
  const flyTo = (lat, lon, minZ) => {
    const v0 = viewRef.current;
    if (!v0) return;
    const z = Math.max(v0.z, minZ);
    const k = 2 ** (z - v0.z);
    const from = { cx: v0.cx * k, cy: v0.cy * k }, to = { cx: worldX(lon, z), cy: worldY(lat, z) };
    const id = ++tween.current, t0 = Date.now(), dur = ms(420);
    const step = () => {
      if (id !== tween.current) return; // un autre déplacement (ou le doigt) a pris la main
      const p = dur ? Math.min(1, (Date.now() - t0) / dur) : 1, e = 1 - (1 - p) ** 3;
      setView({ z, cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e });
      if (p < 1) requestAnimationFrame(step);
    };
    step();
  };
  const pop = useRef(new Animated.Value(1)).current; // l'épingle choisie grossit avec un petit rebond
  useEffect(() => { // commerce choisi dans la liste ou sur la carte : la carte s'y rend
    const p = places.find((x) => x.id === selected);
    if (!p) return;
    flyTo(p.lat, p.lon, 15);
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [selected]);
  const drag = useRef(null);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 6,
    onPanResponderGrant: () => { tween.current++; drag.current = viewRef.current; },
    onPanResponderMove: (_, g) => { const v = drag.current; if (v) setView({ ...v, cx: v.cx - g.dx, cy: v.cy - g.dy }); },
    onPanResponderTerminationRequest: () => false,
  })).current;
  const zoom = (d) => setView((v) => { if (!v) return v; const z = Math.max(3, Math.min(18, v.z + d)); const k = 2 ** (z - v.z); return { z, cx: v.cx * k, cy: v.cy * k }; });
  const tiles = [];
  if (view && w) {
    const left = view.cx - w / 2, top = view.cy - height / 2, n = 2 ** view.z;
    for (let ty = Math.floor(top / TILE); ty <= Math.floor((top + height) / TILE); ty++) {
      if (ty < 0 || ty >= n) continue;
      for (let tx = Math.floor(left / TILE); tx <= Math.floor((left + w) / TILE); tx++) {
        const x = ((tx % n) + n) % n;
        tiles.push(<TileImage key={`${view.z}/${tx}/${ty}`} source={{ uri: `https://tile.openstreetmap.org/${view.z}/${x}/${ty}.png`, headers: OSM_HEADERS }}
          cachePolicy="disk" transition={120} recyclingKey={`${view.z}/${x}/${ty}`}
          style={{ position: "absolute", left: tx * TILE - left, top: ty * TILE - top, width: TILE, height: TILE }} />);
      }
    }
  }
  const at = (p) => ({ x: worldX(p.lon, view.z) - (view.cx - w / 2), y: worldY(p.lat, view.z) - (view.cy - height / 2) });
  const pin = PIN();
  return (
    <View style={{ height, backgroundColor: isDark() ? "#1B231E" : "#E8EEE9", overflow: "hidden" }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} {...pan.panHandlers}>
      {tiles}
      {isDark() ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(0,0,0,0.35)" }]} /> : null}
      {view && w ? (() => { const me = at(center); return <View pointerEvents="none" style={{ position: "absolute", left: me.x - 9, top: me.y - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: "#2F7BF5", borderWidth: 3, borderColor: "#fff" }} />; })() : null}
      {view && w ? places.slice(0, 120).map((p) => {
        const q = at(p), sel = p.id === selected, sz = sel ? 40 : 34;
        if (q.x < -40 || q.y < -40 || q.x > w + 40 || q.y > height + 40) return null;
        return (
          <Animated.View key={p.id} style={{ position: "absolute", left: q.x - sz / 2, top: q.y - sz, width: sz, height: sz, zIndex: sel ? 2 : 1, elevation: sel ? 6 : 3, transform: sel ? [{ translateY: sz / 2 }, { scale: pop }, { translateY: -sz / 2 }] : [] }}>
            <Pressable onPress={() => { haptic.tap(); onSelect && onSelect(p.id); }} hitSlop={6} accessibilityRole="button" accessibilityLabel={p.name || ""}
              style={({ pressed }) => ({ flex: 1, borderRadius: sz / 2, borderBottomLeftRadius: 6, transform: [{ rotate: "-45deg" }, { scale: pressed ? 0.88 : 1 }],
                backgroundColor: sel ? "#0B5139" : pin[p.halal] || pin.yes, borderWidth: 2.5, borderColor: "#fff", alignItems: "center", justifyContent: "center" })}>
              <View style={{ transform: [{ rotate: "45deg" }] }}><Glyph paths={ICON[p.cat] || ICON.other} size={sel ? 19 : 16} color="#fff" width={2.2} /></View>
            </Pressable>
          </Animated.View>
        );
      }) : null}
      <View style={{ position: "absolute", right: 10, bottom: 22, borderRadius: 10, overflow: "hidden", backgroundColor: C.surface, elevation: 3 }}>
        {[[1, "+"], [-1, "−"]].map(([d, l]) => (
          <Pressable key={l} onPress={() => zoom(d)} accessibilityRole="button" accessibilityLabel={l} style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center", borderTopWidth: d < 0 ? StyleSheet.hairlineWidth : 0, borderTopColor: C.line }}>
            <Text style={{ fontSize: 22, fontWeight: "700", color: C.fg }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ position: "absolute", right: 4, bottom: 2, fontSize: 9.5, color: "#333", backgroundColor: "rgba(255,255,255,0.75)", paddingHorizontal: 4 }}>© OpenStreetMap</Text>
    </View>
  );
}

export default function PlacesMap(props) {
  return Platform.OS === "android" ? <NativeMap height={260} {...props} /> : <WebMap {...props} />;
}

function WebMap({ center, places, selected, onSelect, height = 260 }) {
  const ref = useRef(null);
  // Moteur de la page arrêté par le système (mémoire, pilote graphique) : sans réponse, Android ferme
  // toute l'app (écran blanc). On recrée la carte une fois, puis on laisse la liste seule.
  const [gone, setGone] = useState(0);
  const onGone = () => setGone((n) => n + 1);
  const doc = useMemo(() => html(center, places.slice(0, 120).map((p) => ({ id: p.id, lat: p.lat, lon: p.lon, n: p.name || "", c: PIN()[p.halal] || PIN().yes, i: ICON[p.cat] || ICON.other })), isDark()),
    [center.lat, center.lon, places.map((p) => p.id).join(","), isDark()]);
  useEffect(() => {
    if (selected && ref.current && ref.current.injectJavaScript) ref.current.injectJavaScript(`window.focusPlace&&window.focusPlace(${safeJson(String(selected))});true;`);
  }, [selected]);
  return (
    // Android : une WebView découpée par des coins arrondis (overflow: hidden) peut faire planter l'app ou
    // laisser un écran tout blanc ; on garde l'arrondi sur iPhone seulement, et la WebView sur son propre
    // calque (opacité 0,99, contournement connu de react-native-webview).
    <View style={Platform.OS === "android" ? { height, backgroundColor: C.tint } : { height, borderRadius: R.lg, overflow: "hidden", backgroundColor: C.tint }}>
      {gone > 1 ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 20 }}>
          <Text style={{ color: C.muted, fontWeight: "700", textAlign: "center" }}>{t("msg.load_error.t")}</Text>
        </View>
      ) : (
      <SafeWebView key={gone} ref={ref} source={{ html: doc, baseUrl: PAGE_BASE }}
        onRenderProcessGone={onGone} onContentProcessDidTerminate={onGone} style={Platform.OS === "android" ? { flex: 1, opacity: 0.99 } : { flex: 1 }}
        onMessage={(e) => { try { const m = JSON.parse(e.nativeEvent.data); if (m && typeof m.id === "string" && places.some((p) => p.id === m.id)) onSelect && onSelect(m.id); } catch { /* message inconnu */ } }} />
      )}
    </View>
  );
}
