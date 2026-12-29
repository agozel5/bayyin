// Page Bayyin Premium : ce qu'apporte l'abonnement, les offres du store, l'achat et la restauration.
import React, { useEffect, useState } from "react";
import { View, ScrollView, Pressable, Linking, Platform, ActivityIndicator, useWindowDimensions } from "react-native";
import { Text } from "../components/Text";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt, Muted, Row } from "../components/ui";
import { Art, Tile, Glyph } from "../components/Art";
import Beam from "../components/Beam";
import { Khatam } from "../components/Cards";
import { C, R, dir, lift, isDark, STATUS_COLORS } from "../theme";
import { t, locale } from "../i18n";
import { haptic } from "../motion";
import { getPlans, buy, restore, isPremium, premiumState, onPremium, openManage } from "../premium";
import { mascot } from "../../../public/lib/mascot.js";
import { LegalDoc } from "./SettingsScreen";

const FEATS = [
  ["recipe", "#4C64D6", '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v5h5M9 13l2 2 4-4"/>'],
  ["family", "#E46A3C", '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9.5" r="2.3"/><path d="M3.5 19c0-3 2.5-5.2 5.5-5.2s5.5 2.2 5.5 5.2M14.5 15c.8-.6 1.6-.8 2.5-.8 2.2 0 4 1.7 4 4"/>'],
  ["aisle", "#1FA597", '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><circle cx="8.5" cy="10" r="2.2"/><circle cx="15.5" cy="10" r="2.2"/><circle cx="12" cy="16" r="2.2"/>'],
  ["basket", "#E0457B", '<path d="M3 4h2l2.5 11h11L21 7H7"/><circle cx="9.5" cy="19.5" r="1.5"/><circle cx="17" cy="19.5" r="1.5"/>'],
  ["compare", "#4C64D6", '<path d="M4 8h13l-3-3M20 16H7l3 3"/>'],
  ["menu", "#E46A3C", '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-3 4-3 7h3v11M16 3v7"/>'],
  ["travel", "#2F8FCF", '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>'],
  ["rankings", "#E2A812", '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4"/>'],
  ["history", "#8A63DA", '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'],
  ["offline", "#2F6FC0", '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>'],
];

const SHOWN = 5; // avantages visibles avant « Voir les 10 avantages »

export default function PremiumScreen({ onClose, feature, toast }) {
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState(null); // null : chargement ; [] : indisponible
  const [pick, setPick] = useState("year");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false); // liste complète des avantages
  const { height, fontScale } = useWindowDimensions();
  const small = height < 740 || fontScale > 1.2; // petit écran ou grands caractères : en-tête resserré
  const tiny = height < 660; // très petit écran : sans mascotte, pour voir au moins un avantage
  const [doc, setDoc] = useState(null); // conditions ou confidentialité dépliées en bas de page
  const [, setTick] = useState(0);
  useEffect(() => onPremium(() => setTick((n) => n + 1)), []);
  useEffect(() => { getPlans().then(setPlans).catch(() => setPlans([])); }, []);
  const st = premiumState();
  const on = st.enabled && st.active; // statut réel, pas l'accès provisoire du démarrage
  const plan = plans && (plans.find((p) => p.id === pick) || plans[0]);
  // La fonction qui a amené ici passe en tête de liste
  const feats = feature ? [...FEATS].sort((a, b) => (b[0] === feature) - (a[0] === feature)) : FEATS;
  const shown = on || all ? feats : feats.slice(0, SHOWN);
  const store = Platform.OS === "ios" ? "Apple" : "Google Play";

  const buying = st.enabled && !on; // les offres restent fixées en bas de l'écran

  const doBuy = async () => {
    if (!plan || busy) return;
    haptic.light();
    setBusy(true);
    try {
      if (await buy(plan)) { haptic.success(); toast && toast(t("premium.welcome")); }
    } catch { toast && toast(t("premium.err.store")); }
    setBusy(false);
  };
  const doRestore = async () => {
    setBusy(true);
    try { toast && toast(t((await restore()) ? "premium.restored" : "premium.none_found")); } catch { toast && toast(t("premium.err.store")); }
    setBusy(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: buying ? 44 : insets.bottom + 40, gap: 18 }}>
      {/* En-tête doré */}
      <View style={{ paddingTop: insets.top + 10, paddingHorizontal: 20, paddingBottom: small ? 18 : 24, backgroundColor: isDark() ? "#3A2C08" : "#F6E7B8", overflow: "hidden", borderBottomLeftRadius: 30, borderBottomRightRadius: 30 }}>
        <Khatam opacity={isDark() ? 0.18 : 0.25} />
        <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")} style={{ alignSelf: dir().rtl ? "flex-end" : "flex-start", padding: 4, transform: [{ scaleX: dir().rtl ? -1 : 1 }] }}>
          <Glyph paths='<path d="M15 5l-7 7 7 7"/>' size={24} color={isDark() ? "#F6E7B8" : "#5A4310"} width={2.2} />
        </Pressable>
        <View style={{ alignItems: "center", gap: 8, marginTop: tiny ? -6 : 0 }}>
          {tiny ? null : <Art xml={mascot("star", { size: small ? 76 : 104 })} size={small ? 76 : 104} />}
          {tiny ? null : <Text style={{ fontSize: 13, fontWeight: "900", letterSpacing: 1.5, color: isDark() ? "#F0C75E" : "#9A6B00" }}>BAYYIN PREMIUM</Text>}
          <Text accessibilityRole="header" style={{ fontSize: tiny ? 21 : 26, lineHeight: tiny ? 26 : 31, fontWeight: "900", color: isDark() ? "#FFF4D6" : "#3B2C06", textAlign: "center", letterSpacing: -0.4 }}>{on ? t("premium.active_t") : t("premium.title")}</Text>
          <Text style={{ fontSize: 15, lineHeight: 21, color: isDark() ? "#E9D9AE" : "#6B5214", textAlign: "center" }}>{on ? t("premium.thanks") : t("premium.lead")}</Text>
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, gap: 18 }}>
        {feature && !on ? (
          <View style={{ padding: 12, borderRadius: R.md, backgroundColor: STATUS_COLORS.mashbouh[1] }}>
            <Txt style={{ color: STATUS_COLORS.mashbouh[0], fontWeight: "700", fontSize: 14.5 }}>{t(`premium.need.${feature}`)}</Txt>
          </View>
        ) : null}

        <View style={[{ backgroundColor: C.surface, borderRadius: R.xl, overflow: "hidden" }, lift()]}>
          {shown.map(([id, color, paths], i) => (
            <Row key={id} gap={14} style={{ padding: 14, alignItems: "flex-start", borderTopWidth: i ? 0.5 : 0, borderTopColor: C.line }}>
              <Tile color={color} paths={paths} size={38} />
              <View style={{ flex: 1, gap: 2 }}>
                <Txt style={{ fontWeight: "800" }}>{t(`premium.f.${id}`)}</Txt>
                <Muted style={{ fontSize: 14, lineHeight: 20 }}>{t(`premium.f.${id}.d`)}</Muted>
              </View>
              {on ? <Glyph name="check" size={18} color={C.brand} width={2.6} /> : null}
            </Row>
          ))}
          {shown.length < feats.length ? (
            <Pressable onPress={() => { haptic.tap(); setAll(true); }} accessibilityRole="button" style={({ pressed }) => ({ padding: 14, alignItems: "center", borderTopWidth: 0.5, borderTopColor: C.line, backgroundColor: pressed ? C.tint : "transparent" })}>
              <Text style={{ color: C.brand, fontWeight: "800", fontSize: 15 }}>{t("premium.see_all", { n: feats.length })}</Text>
            </Pressable>
          ) : null}
        </View>

        {on ? (
          <View style={{ gap: 10 }}>
            {st.expires ? <Muted style={{ textAlign: "center" }}>{t("premium.until")} {new Date(st.expires).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" })}</Muted> : null}
            <Pressable onPress={() => openManage()} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 10 }}>
              <Text style={{ color: C.brand, fontWeight: "800", fontSize: 15 }}>{t("premium.manage_store")} ↗</Text>
            </Pressable>
          </View>
        ) : !st.enabled ? (
          // Achat pas encore ouvert : toutes les fonctions restent gratuites en attendant
          <View style={{ padding: 16, borderRadius: R.lg, gap: 6, alignItems: "center", backgroundColor: isDark() ? "#3A2C08" : "#FBF1D3", borderWidth: 1, borderColor: isDark() ? "#5A4512" : "#EED79A" }}>
            <Text style={{ fontSize: 16, fontWeight: "900", color: isDark() ? "#F0C75E" : "#8A5F00" }}>{t("premium.soon")}</Text>
            <Muted style={{ textAlign: "center", fontSize: 14, lineHeight: 20 }}>{t("premium.soon_p")}</Muted>
          </View>
        ) : null}

        {plan && !on && st.enabled ? <Muted style={{ fontSize: 12.5, lineHeight: 18, textAlign: "center" }}>{plan.trialDays ? t("premium.terms_fine", { store }) : t("premium.store_legal", { store })}</Muted> : null}

        {!on && st.enabled ? (
          <Pressable onPress={doRestore} disabled={busy} accessibilityRole="button" style={{ alignItems: "center", paddingVertical: 6 }}>
            <Text style={{ color: C.brand, fontWeight: "800", fontSize: 15 }}>{t("premium.restore")}</Text>
          </Pressable>
        ) : null}

        <View style={{ padding: 14, borderRadius: R.lg, backgroundColor: C.tint, gap: 4 }}>
          <Txt style={{ fontWeight: "800", fontSize: 14.5 }}>{t("premium.free_t")}</Txt>
          <Muted style={{ fontSize: 14, lineHeight: 20 }}>{t("premium.free_p")}</Muted>
        </View>

        {/* Conditions de l'abonnement et confidentialité, lisibles avant l'achat */}
        <Row gap={18} style={{ justifyContent: "center" }}>
          {[["sales", "premium.link_terms"], ["privacy", "premium.link_privacy"]].map(([id, k]) => (
            <Pressable key={id} onPress={() => { haptic.tap(); setDoc(doc === id ? null : id); }} accessibilityRole="button" hitSlop={8}>
              <Text style={{ color: C.muted, fontSize: 13.5, fontWeight: "700", textDecorationLine: "underline" }}>{t(k)}</Text>
            </Pressable>
          ))}
        </Row>
        {doc ? <LegalDoc key={doc} id={doc} open /> : null}
      </View>
    </ScrollView>
    {buying ? (
      // Prix et essai toujours visibles ; la barre chevauche un peu le contenu pour garder ses coins arrondis
      <View style={{ marginTop: -22, paddingTop: 18, paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 10) + 6, gap: 12, backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24,
        shadowColor: "#0E2A1C", shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: -6 }, elevation: 16 }}>
        {plans === null ? (
          <Row gap={10} style={{ justifyContent: "center", minHeight: 150 }}><ActivityIndicator color={C.brand} /><Muted>{t("premium.loading")}</Muted></Row>
        ) : !plans.length ? (
          <Muted style={{ textAlign: "center", paddingVertical: 8 }}>{t("premium.unavailable")}</Muted>
        ) : (
          <>
            <View style={{ flexDirection: dir().row, gap: 10 }}>
              {plans.map((p) => {
                const sel = plan.id === p.id, year = p.id === "year";
                return (
                  <Pressable key={p.id} onPress={() => { haptic.tap(); setPick(p.id); }} accessibilityRole="radio" accessibilityState={{ checked: sel }}
                    style={{ flex: 1, paddingHorizontal: 12, paddingTop: 13, paddingBottom: 10, gap: 1, borderRadius: 16, borderWidth: 2, borderColor: sel ? "#D9A21B" : C.line, backgroundColor: sel ? (isDark() ? "#2E260F" : "#FFFBEF") : C.surface }}>
                    {year ? (
                      <View style={{ position: "absolute", top: -11, [dir().rtl ? "right" : "left"]: 10, maxWidth: "92%", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, backgroundColor: "#9A6B00" }}>
                        <Text numberOfLines={1} maxFontSizeMultiplier={1.1} style={{ color: "#fff", fontSize: 11, fontWeight: "900" }}>{t("premium.best")}</Text>
                      </View>
                    ) : null}
                    <Txt maxFontSizeMultiplier={1.3} style={{ fontWeight: "800", fontSize: 14 }}>{t(`premium.plan.${p.id}`)}</Txt>
                    <Text maxFontSizeMultiplier={1.3} style={{ fontSize: 17, fontWeight: "900", color: C.fg, textAlign: dir().ta }}>{p.price}<Text style={{ fontSize: 12.5, fontWeight: "700", color: C.muted }}>{t(year ? "premium.per_year" : "premium.per_month")}</Text></Text>
                    <Muted maxFontSizeMultiplier={1.3} style={{ fontSize: 12.5 }}>{year && p.perMonth ? t("premium.year_sub", { p: p.perMonth }) : year ? "" : t("premium.month_sub")}</Muted>
                  </Pressable>
                );
              })}
            </View>
            <Beam active={!busy}>
              <Pressable onPress={doBuy} disabled={busy} accessibilityRole="button"
                style={({ pressed }) => ({ paddingVertical: 16, paddingHorizontal: 10, borderRadius: 18, alignItems: "center", backgroundColor: pressed ? "#B8860F" : "#D9A21B", opacity: busy ? 0.7 : 1 })}>
                {busy ? <ActivityIndicator color="#fff" /> : <Text maxFontSizeMultiplier={1.3} style={{ color: "#fff", fontWeight: "900", fontSize: 17, textAlign: "center" }}>{plan.trialDays ? t("premium.cta_trial", { n: plan.trialDays }) : t("premium.cta")}</Text>}
              </Pressable>
            </Beam>
            {plan.trialDays ? <Text maxFontSizeMultiplier={1.3} style={{ textAlign: "center", fontSize: 14, fontWeight: "800", color: C.fg }}>{t("premium.trial_line", { n: plan.trialDays, price: `${plan.price}${t(plan.id === "year" ? "premium.per_year" : "premium.per_month")}` })}</Text> : null}
          </>
        )}
      </View>
    ) : null}
    </View>
  );
}
