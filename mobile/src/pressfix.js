// Android : un bouton touché dans un écran qui vient d'arriver en glissant ne réagissait pas.
// Pendant un appui, React Native vérifie à chaque petit mouvement du doigt (Android en envoie presque
// toujours) que le doigt est resté sur le bouton, d'après une position mesurée du bouton ; dans une vue
// déplacée par une animation native, cette mesure peut être fausse (bouton cru hors de l'écran) et l'appui
// était annulé. On accepte donc aussi un doigt resté à moins de 24 px de l'endroit où il s'est posé.
import { Platform } from "react-native";
import { dlog } from "./diag";

let done = false;
export function installPressFix() {
  if (done || Platform.OS !== "android") return;
  done = true;
  try {
    const P = require("react-native/Libraries/Pressability/Pressability").default;
    const proto = P && P.prototype;
    if (!proto || typeof proto._isTouchWithinResponderRegion !== "function" || typeof proto._receiveSignal !== "function") return;
    const within = proto._isTouchWithinResponderRegion;
    const receive = proto._receiveSignal;
    let noted = 0;
    proto._receiveSignal = function (signal, event) {
      if (signal === "RESPONDER_GRANT") {
        const n = event && event.nativeEvent;
        this.__bayyinStart = n ? { x: n.pageX, y: n.pageY } : null;
      }
      return receive.call(this, signal, event);
    };
    proto._isTouchWithinResponderRegion = function (touch, region) {
      if (within.call(this, touch, region)) return true;
      const s = this.__bayyinStart;
      if (s && touch && Math.hypot(s.x - touch.pageX, s.y - touch.pageY) < 24) {
        if (noted++ < 30) dlog("appui", `zone mesurée fausse, appui gardé (${Math.round(touch.pageX)},${Math.round(touch.pageY)})`);
        return true;
      }
      return false;
    };
  } catch (e) {
    dlog("appui", "correctif indisponible " + (e && e.message));
  }
}
