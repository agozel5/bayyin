// Retour par glissement depuis le bord de l'écran (comme sur iPhone) : l'écran suit le doigt,
// puis se ferme si on l'a tiré assez loin ou assez vite.
import { createContext, useContext, useEffect as useEffect2, useRef } from "react";
import { Animated, PanResponder, Dimensions, BackHandler, Easing, Platform } from "react-native";
import { dir } from "../theme";
import { haptic } from "../motion";

// Verrou : tant qu'une visionneuse plein écran est ouverte (photos du produit), le geste de retour est
// suspendu. Sans lui, balayer vers la photo précédente depuis le bord fermait la fiche entière.
export const swipeLock = { n: 0 };
const EDGE = 22; // largeur du bord qui déclenche le retour (les listes horizontales commencent après)
// Android : le glissement depuis le bord appartient au système (geste « retour », reçu par le bouton retour
// de l'app). Un second geste maison sur le même bord se faisait voler le doigt par le système et pouvait
// rester « accroché » : plus aucun bouton de l'app ne répondait. Sur Android, seul le geste du système reste.
const OWN_GESTURE = Platform.OS !== "android";
/**
 * opts.dx / opts.active : valeurs partagées (l'écran du dessous les lit pour glisser avec, comme sur iPhone).
 * onBack() : renvoie true si l'écran reste (retour « intérieur ») ; sinon l'écran est retiré tout de suite
 * (il est déjà sorti de l'écran), et les valeurs sont remises à zéro à l'image suivante.
 */
export function useEdgeSwipe(onBack, enabled = true, opts = {}) {
  const own = useRef(new Animated.Value(0)).current;
  const ownActive = useRef(new Animated.Value(0)).current;
  const dx = opts.dx || own;
  const active = opts.active || ownActive;
  const back = useRef(onBack);
  back.current = onBack;
  const on = useRef(enabled); // valeur à jour (le geste est créé une seule fois)
  on.current = enabled;
  const vals = useRef({ dx, active });
  vals.current = { dx, active };
  const reset = () => { vals.current.dx.setValue(0); vals.current.active.setValue(0); };
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponderCapture: (e, g) => {
      if (!OWN_GESTURE || swipeLock.n > 0) return false;
      if (!(typeof on.current === "function" ? on.current() : on.current)) return false;
      const W = Dimensions.get("window").width;
      const rtl = dir().rtl;
      const edge = opts.edge || EDGE;
      const fromEdge = rtl ? g.x0 > W - edge : g.x0 < edge;
      const toward = rtl ? g.dx < -8 : g.dx > 8;
      return fromEdge && toward && Math.abs(g.dx) > Math.abs(g.dy) * 1.5;
    },
    onPanResponderGrant: () => { vals.current.dx.setValue(0); vals.current.active.setValue(1); },
    onPanResponderMove: (e, g) => vals.current.dx.setValue(dir().rtl ? Math.min(0, g.dx) : Math.max(0, g.dx)),
    // le geste garde le doigt jusqu'au bout (sinon la liste qui défile le reprend en cours de route)
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (e, g) => {
      const W = Dimensions.get("window").width;
      const d = Math.abs(g.dx), v = Math.abs(g.vx);
      const { dx: X } = vals.current;
      if (d > W * 0.33 || v > 0.5) {
        haptic.tap();
        Animated.timing(X, { toValue: (dir().rtl ? -1 : 1) * W, duration: Math.max(120, 260 * (1 - d / W)), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
          // true : remise à zéro tout de suite ; "manual" : le propriétaire remet à zéro quand l'écran est retiré
          const stay = back.current && back.current();
          if (stay === true) reset(); else if (stay !== "manual") requestAnimationFrame(() => requestAnimationFrame(reset));
        });
      } else Animated.spring(X, { toValue: 0, useNativeDriver: true, friction: 9, tension: 80 }).start(() => vals.current.active.setValue(0));
    },
    onPanResponderTerminate: () => Animated.spring(vals.current.dx, { toValue: 0, useNativeDriver: true }).start(() => vals.current.active.setValue(0)),
  })).current;
  return { dx, active, panHandlers: pan.panHandlers };
}

/** Style de l'écran du dessous pendant le glissement : il part de 30 % à gauche et revient en place. */
export function underStyle(dx, active) {
  const W = Dimensions.get("window").width;
  const s = dir().rtl ? -1 : 1;
  return { transform: [{ translateX: Animated.multiply(active, dx.interpolate({ inputRange: s > 0 ? [0, W] : [-W, 0], outputRange: s > 0 ? [-W * 0.3, 0] : [0, W * 0.3], extrapolate: "clamp" })) }] };
}
/** Voile sombre sur l'écran du dessous, qui s'efface pendant le glissement */
export function underShade(dx, active) {
  const W = Dimensions.get("window").width;
  return { opacity: Animated.multiply(active, dx.interpolate({ inputRange: dir().rtl ? [-W, 0] : [0, W], outputRange: dir().rtl ? [0, 0.18] : [0.18, 0], extrapolate: "clamp" })) };
}

// Retour « intérieur » : un écran qui a sa propre sous-page (un rayon des classements…) reprend
// le geste de retour et le bouton retour d'Android pour revenir à sa liste au lieu de se fermer.
export const InnerBackContext = createContext(null);
export function useInnerBack(handler) {
  const slot = useContext(InnerBackContext);
  useEffect2(() => {
    if (!handler) return undefined;
    // Dans un écran empilé, c'est le bouton retour central de l'app qui appelle ce retour intérieur,
    // et seulement si l'écran est au-dessus. (Un écouteur Android ici se réinscrivait à chaque rendu et
    // passait devant : le retour fermait le rayon caché sous une fiche au lieu de la fiche.)
    if (slot) {
      slot.current = handler;
      return () => { if (slot.current === handler) slot.current = null; };
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { handler(); return true; });
    return () => sub.remove();
  }, [handler]);
}

/**
 * Retour par glissement depuis le bord, à l'intérieur d'un même onglet (résultats d'un rayon → rayons,
 * liste de l'historique → bilan) : la page suit le doigt puis revient à l'état précédent.
 */
export function BackSwipe({ enabled, onBack, children }) {
  // bord plus large que pour les écrans empilés : rien d'autre ne glisse au bord de ces pages
  const swipe = useEdgeSwipe(() => { onBack(); return true; }, enabled, { edge: 44 });
  useInnerBack(enabled ? onBack : null); // bouton / geste retour d'Android : même retour
  return (
    <Animated.View {...swipe.panHandlers} style={{ flex: 1, transform: [{ translateX: swipe.dx }] }}>
      {children}
    </Animated.View>
  );
}
