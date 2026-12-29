// Panneaux qui montent du bas : on les ferme en les tirant vers le bas (barre, titre, ou contenu quand il
// est tout en haut), avec la croix, ou en touchant à côté.
import React, { useEffect, useRef } from "react";
import { View, Pressable, Animated, PanResponder } from "react-native";
import { Glyph } from "./Art";
import { Text } from "./Text";
import { C, dir } from "../theme";
import { t } from "../i18n";
import { haptic } from "../motion";
import { swipeLock } from "./EdgeSwipe";

/** { style, body, head, dragged, scroll } : à poser sur l'enveloppe du panneau, son en-tête et son ScrollView */
export function useDragDown(visible, onClose) {
  const dy = useRef(new Animated.Value(0)).current;
  const top = useRef(0); // défilement du contenu
  const last = useRef(0); // dernier glissement : le lâcher ne doit pas ouvrir la ligne sous le doigt
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => { if (visible) { dy.setValue(0); top.current = 0; } }, [visible]);
  // iPhone : les touchers d'un panneau remontent aussi à la page d'où il vient ; sans ce verrou, glisser depuis
  // le bord dans le panneau déclenchait le retour de cette page
  useEffect(() => { if (!visible) return; swipeLock.n++; return () => { swipeLock.n--; }; }, [!!visible]);
  const make = (anywhere) => {
    const want = (_, g) => g.dy > 8 && g.dy > Math.abs(g.dx) * 1.2 && (anywhere || top.current <= 0);
    const back = () => Animated.spring(dy, { toValue: 0, useNativeDriver: false, friction: 9, tension: 80 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: want,
      onMoveShouldSetPanResponderCapture: want,
      onPanResponderMove: (_, g) => { last.current = Date.now(); dy.setValue(Math.max(0, g.dy)); },
      onPanResponderRelease: (_, g) => { last.current = Date.now(); if (g.dy > 90 || (g.dy > 24 && g.vy > 0.6)) { haptic.tap(); close.current(); } else back(); },
      onPanResponderTerminate: back,
      onPanResponderTerminationRequest: () => false,
    }).panHandlers;
  };
  const body = useRef(null), head = useRef(null);
  if (!body.current) { body.current = make(false); head.current = make(true); }
  return {
    style: { transform: [{ translateY: dy }] },
    body: body.current,
    head: head.current,
    dragged: () => Date.now() - last.current < 350,
    scroll: { onScroll: (e) => { top.current = e.nativeEvent.contentOffset.y; }, scrollEventThrottle: 16, bounces: false, overScrollMode: "never" },
  };
}

/** En-tête d'un panneau : barre à tirer, titre et croix */
export function SheetHead({ drag, title, onClose, size = 22, pad = 4 }) {
  return (
    <View {...drag.head} style={{ paddingTop: 10, paddingBottom: 10, paddingHorizontal: pad, gap: 8 }}>
      <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: C.faint, opacity: 0.45 }} />
      <View style={{ flexDirection: dir().row, alignItems: "center", gap: 12 }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: size, fontWeight: "800", color: C.fg, textAlign: dir().ta }}>{title}</Text>
        <Pressable onPress={() => { haptic.tap(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("sheet.back")}
          style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, backgroundColor: pressed ? C.line : C.tint2, alignItems: "center", justifyContent: "center" })}>
          <Glyph paths='<path d="M6 6l12 12M18 6L6 18"/>' size={18} color={C.fg} width={2.3} />
        </Pressable>
      </View>
    </View>
  );
}
