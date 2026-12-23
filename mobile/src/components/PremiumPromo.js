// Faire découvrir Premium : la fenêtre (rayon qui s'allume derrière un téléphone) et la carte de l'accueil.
// Quand les montrer : voir ../promo.js. Le prix et l'essai viennent toujours du store.
import React, { useEffect, useRef, useState } from "react";
import { View, ScrollView, Pressable, Modal, Animated, Easing, useWindowDimensions } from "react-native";
import Svg, { Defs, RadialGradient, LinearGradient, Stop, Rect } from "react-native-svg";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "./Text";
import { Art, Glyph } from "./Art";
import { Txt, Muted } from "./ui";
import { TOOL_ICONS } from "./ToolKit";
import { RANK_ART } from "../../../public/lib/rank-art.js";
import { mascot } from "../../../public/lib/mascot.js";
import { C, R, dir, isDark, VERDICT } from "../theme";
import { t } from "../i18n";
import { haptic, ms, SETTLE, isReduceMotion } from "../motion";
import { halalOn } from "../storage";
import { getPlans } from "../premium";
import { useDragDown } from "./DragDown";

const GOLD = "#D9A21B", INK = "#3B2C06";
const X = '<path d="M6 6l12 12M18 6L6 18"/>';
const MARK = {
  ok: ["#1FA463", '<path d="M5 12.5l4.5 4.5L19 7.5"/>'],
  doubt: ["#C96F0C", '<path d="M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.2"/>'],
  bad: ["#D93A32", '<path d="M7 7l10 10M17 7L7 17"/>'],
};
const SHELVES = [
  [["breakfast_cereals", "ok"], ["yogurts", "doubt"], ["spreads", "ok"], ["cheeses", "ok"], ["sauces", "ok"]],
  [["crisps", "bad"], ["jams", "ok"], ["choco_biscuits", "ok"], ["desserts", "doubt"], ["breads", "ok"]],
];
const PHONE = 116;

function Product({ art, mark, size, x, k, span }) {
  // k (0 → 1) : avancée du téléphone. Le produit s'allume quand le bord droit du téléphone l'atteint.
  const at = Math.min(0.9, Math.max(0.02, (x + size / 2 + 8) / span));
  const on = k.interpolate({ inputRange: [at, at + 0.09], outputRange: [0, 1], extrapolate: "clamp" });
  const pop = k.interpolate({ inputRange: [at, at + 0.06, at + 0.1], outputRange: [0, 1.25, 1], extrapolate: "clamp" });
  const [color, path] = MARK[mark];
  const h = size * 1.45;
  return (
    <View style={{ position: "absolute", left: x, bottom: -3, width: size, height: size }}>
      <Animated.View style={{ position: "absolute", left: (size - h) / 2, top: (size - h) / 2, opacity: on }}>
        <Svg width={h} height={h}>
          <Defs><RadialGradient id={"g" + mark} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor={color} stopOpacity="0.75" /><Stop offset="1" stopColor={color} stopOpacity="0" /></RadialGradient></Defs>
          <Rect width={h} height={h} fill={`url(#g${mark})`} />
        </Svg>
      </Animated.View>
      <View style={{ opacity: 0.34 }}><Art xml={RANK_ART[art]} size={size} /></View>
      <Animated.View style={{ position: "absolute", opacity: on }}><Art xml={RANK_ART[art]} size={size} /></Animated.View>
      <Animated.View style={{ position: "absolute", right: -3, top: -4, width: 23, height: 23, borderRadius: 12, borderWidth: 2, borderColor: "#fff", backgroundColor: color, alignItems: "center", justifyContent: "center", transform: [{ scale: pop }] }}>
        <Glyph paths={path} size={13} color="#fff" width={3.4} />
      </Animated.View>
    </View>
  );
}

function Aisle({ width, k, done }) {
  const cell = width / 5, size = Math.min(70, cell * 0.86);
  const span = width + PHONE;
  const n = (m) => SHELVES.flat().filter((p) => p[1] === m).length;
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: 280, overflow: "hidden", backgroundColor: "#0F5F43" }}>
      <Svg width={width} height={280} style={{ position: "absolute" }}>
        <Defs><LinearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0B4A34" /><Stop offset="1" stopColor="#12724F" /></LinearGradient></Defs>
        <Rect width={width} height={280} fill="url(#wall)" />
      </Svg>
      {SHELVES.map((row, r) => (
        <View key={r} style={{ position: "absolute", left: 0, right: 0, top: r ? 222 : 118, height: 9, backgroundColor: "#EFE4CB" }}>
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 9, height: 0 }}>
            {row.map(([art, mark], i) => <Product key={art} art={art} mark={mark} size={size} x={i * cell + (cell - size) / 2} k={k} span={span} />)}
          </View>
        </View>
      ))}
      <Animated.View style={{ position: "absolute", left: -PHONE - 4, top: 22, width: PHONE, height: 222, borderRadius: 24, borderWidth: 7, borderColor: "#0C1511", backgroundColor: "rgba(150,255,205,0.13)", alignItems: "center",
        transform: [{ translateX: k.interpolate({ inputRange: [0, 1], outputRange: [0, span + 12] }) }] }}>
        <View style={{ marginTop: 5, width: 34, height: 8, borderRadius: 5, backgroundColor: "#0C1511" }} />
      </Animated.View>
      {halalOn() ? (
        <Animated.View style={{ position: "absolute", left: 10, right: 10, bottom: 8, alignItems: "center", opacity: done, transform: [{ scale: done.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
          <View style={{ flexDirection: dir().row, gap: 14, backgroundColor: "#fff", borderRadius: 99, paddingHorizontal: 16, paddingVertical: 6 }}>
            {[["ok", VERDICT.halal_certifie], ["doubt", "#A85A05"], ["bad", VERDICT.haram]].map(([m, c]) => (
              <Text key={m} numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ fontSize: 14, fontWeight: "800", color: c }}>{t(`home.wk_${m}`, { n: n(m) })}</Text>
            ))}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Benefit({ paths, color, text }) {
  const [a, b] = text.split("|");
  return (
    <View style={{ flexDirection: dir().row, alignItems: "center", gap: 12 }}>
      <Glyph paths={paths} size={21} color={color} width={2.1} />
      <Txt style={{ flex: 1, fontSize: 15.5, lineHeight: 21 }}><Text style={{ fontWeight: "800" }}>{a}</Text>{b || ""}</Txt>
    </View>
  );
}

/** Fenêtre de découverte (une seule fois) */
export function PremiumPromoSheet({ visible, onClose, onGo }) {
  const insets = useSafeAreaInsets();
  const { width: W0, height: H } = useWindowDimensions();
  const W = Math.min(W0, 560);
  const drag = useDragDown(visible, onClose);
  const y = useRef(new Animated.Value(1)).current;
  const k = useRef(new Animated.Value(0)).current;
  const done = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(visible);
  const [settled, setSettled] = useState(false);
  const [plan, setPlan] = useState(null);
  useEffect(() => {
    if (visible) {
      setShown(true); setSettled(false); y.setValue(1); k.setValue(0); done.setValue(0); shine.setValue(0);
      getPlans().then((l) => setPlan(l.find((p) => p.id === "year") || l[0] || null)).catch(() => {});
      const go = (v, duration, delay = 0, easing = Easing.linear) => Animated.timing(v, { toValue: 1, duration: ms(duration), delay: ms(delay), easing, useNativeDriver: true });
      if (isReduceMotion()) { k.setValue(1); done.setValue(1); } // animations réduites : le résultat, sans mouvement
      Animated.timing(y, { toValue: 0, duration: ms(340), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
        setSettled(true);
        if (!isReduceMotion()) Animated.sequence([go(k, 2500, 250, Easing.inOut(Easing.quad)), go(done, 260, 0, Easing.out(Easing.quad)), go(shine, 900, 300)]).start();
      });
    } else if (shown) {
      setSettled(false);
      Animated.timing(y, { toValue: 1, duration: ms(200), easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(() => setShown(false));
    }
  }, [visible]);
  const close = () => { haptic.tap(); onClose(); };
  const go = () => { if (drag.dragged()) return; haptic.light(); onClose(); setTimeout(onGo, ms(1) ? 240 : 0); };
  const price = !plan ? "" : plan.trialDays ? t("premium.trial_line", { n: plan.trialDays, price: `${plan.price}${t(plan.id === "year" ? "premium.per_year" : "premium.per_month")}` }) : plan.id === "year" ? (plan.perMonth ? t("promo.price", { p: plan.price, m: plan.perMonth }) : t("promo.price_y", { p: plan.price })) : t("promo.price_m", { p: plan.price });
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ flex: 1, backgroundColor: "rgba(8,20,14,0.55)", opacity: y.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessible={false} />
      </Animated.View>
      <Animated.View {...drag.body} style={[{ position: "absolute", left: (W0 - W) / 2, width: W, bottom: 0 }, drag.style]}>
      <Animated.View accessibilityViewIsModal style={{ maxHeight: H - insets.top - 20, backgroundColor: C.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden",
        transform: SETTLE && settled ? [] : [{ translateY: y.interpolate({ inputRange: [0, 1], outputRange: [0, H] }) }] }}>
        <ScrollView {...drag.scroll} contentContainerStyle={{ paddingBottom: insets.bottom + 8 }}>
          <Aisle width={W} k={k} done={done} />
          <View style={{ paddingHorizontal: 22, paddingTop: 18 }}>
            <Txt accessibilityRole="header" style={{ fontSize: 24, lineHeight: 29, fontWeight: "800", letterSpacing: -0.4 }}>{t("promo.title")}</Txt>
            <Muted style={{ fontSize: 15.5, lineHeight: 22, marginTop: 7 }}>{t("promo.lead")}</Muted>
            {/* Très petit écran : le bouton doit rester visible sans défiler */}
            {H < 640 ? <View style={{ height: 16 }} /> : (
            <View style={{ gap: 11, marginTop: 14, marginBottom: 18 }}>
              <Benefit paths={TOOL_ICONS.menu} color={isDark() ? "#F08A5D" : "#C4511F"} text={t("promo.b_menu")} />
              <Benefit paths={TOOL_ICONS.travel} color={isDark() ? "#6FA6DE" : "#2F6FC0"} text={t("promo.b_travel")} />
              <Benefit paths={TOOL_ICONS.recipe} color={isDark() ? "#A98BEA" : "#7A52CC"} text={t("promo.b_recipe")} />
            </View>
            )}
            <Pressable onPress={go} accessibilityRole="button" style={({ pressed }) => ({ paddingVertical: 16, paddingHorizontal: 12, borderRadius: 18, overflow: "hidden", alignItems: "center", backgroundColor: pressed ? "#C08E12" : GOLD })}>
              <Animated.View pointerEvents="none" style={{ position: "absolute", top: -10, bottom: -10, left: -70, width: 46, backgroundColor: "rgba(255,255,255,0.38)", transform: [{ translateX: shine.interpolate({ inputRange: [0, 1], outputRange: [0, W + 90] }) }, { rotate: "16deg" }] }} />
              <Text style={{ color: INK, fontWeight: "800", fontSize: 17, textAlign: "center" }}>{plan && plan.trialDays ? t("premium.cta_trial", { n: plan.trialDays }) : t("promo.cta")}</Text>
            </Pressable>
            {price ? <Muted style={{ fontSize: 13.5, lineHeight: 19, textAlign: "center", marginTop: 11 }}>{price}</Muted> : null}
            <Pressable onPress={close} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 13 }}>
              <Text style={{ color: C.muted, fontWeight: "700", fontSize: 15.5 }}>{t("promo.later")}</Text>
            </Pressable>
          </View>
        </ScrollView>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ position: "absolute", top: 12, [dir().rtl ? "left" : "right"]: 14, width: 32, height: 32, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.95)", alignItems: "center", justifyContent: "center" }}>
          <Glyph paths={X} size={17} color="#4B5850" width={2.4} />
        </Pressable>
      </Animated.View>
      </Animated.View>
    </Modal>
  );
}

/** Rappel discret sur l'accueil (30 jours après la fenêtre) */
export function PremiumPromoCard({ onClose, onGo }) {
  const dark = isDark();
  const ink = dark ? "#F6E7B8" : INK, soft = dark ? "#D9C68C" : "#6B5214";
  return (
    <View style={{ borderRadius: R.xl, borderWidth: 1, borderColor: dark ? "#5A4512" : "#EED79A", backgroundColor: dark ? "#3A2C08" : "#FBF1D3" }}>
      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14 }}>
        <Art xml={mascot("star", { size: 92 })} size={92} />
        <View style={{ flex: 1, gap: 3, alignItems: dir().align, [dir().rtl ? "paddingLeft" : "paddingRight"]: 20 }}>
          <Text accessibilityRole="header" style={{ fontSize: 17, lineHeight: 21, fontWeight: "800", color: ink, textAlign: dir().ta }}>{t("promo.card_t")}</Text>
          <Text style={{ fontSize: 14.5, lineHeight: 19, color: soft, textAlign: dir().ta }}>{t("promo.card_p")}</Text>
          <Pressable onPress={() => { haptic.light(); onClose(); onGo(); }} accessibilityRole="button" hitSlop={8} style={({ pressed }) => ({ marginTop: 5, paddingHorizontal: 18, paddingVertical: 8, borderRadius: 99, backgroundColor: pressed ? "#C08E12" : GOLD })}>
            <Text style={{ fontSize: 14.5, fontWeight: "800", color: INK }}>{t("promo.card_go")}</Text>
          </Pressable>
        </View>
      </View>
      <Pressable onPress={() => { haptic.tap(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ position: "absolute", top: 10, [dir().rtl ? "left" : "right"]: 10, padding: 4 }}>
        <Glyph paths={X} size={17} color={soft} width={2.4} />
      </Pressable>
    </View>
  );
}
