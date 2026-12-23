// Quand faire découvrir Premium (règles seules, sans interface : testées dans test/promo.test.js).
// 1) une fenêtre, une seule fois, après le 10e produit et au retour sur l'accueil ;
// 2) puis une carte sur l'accueil, 30 jours après, deux fois au plus. Jamais pour un abonné.
export const PROMO_AT = 10, PROMO_GAP = 30 * 864e5, PROMO_MAX = 3;

let opened = false; // une fiche a été ouverte depuis le lancement : la fenêtre n'apparaît jamais à l'ouverture de l'app
export const promoScan = () => { opened = true; };
export const promoOpened = () => opened;

/** "sheet" | "card" | null */
export function promoDue({ locked, scans = 0, promo, reviewAsked = 0, fresh = false, now = Date.now() }) {
  if (!locked) return null;
  const n = (promo && promo.n) || 0;
  if (n >= PROMO_MAX) return null;
  if (n === 0) {
    if (!fresh || scans < PROMO_AT) return null;
    return now - reviewAsked < 864e5 ? null : "sheet"; // jamais le même jour que la demande d'avis
  }
  return now - (promo.at || 0) >= PROMO_GAP ? "card" : null;
}
/** À enregistrer quand la fenêtre s'affiche, ou quand la carte est fermée ou ouverte */
export const promoNext = (promo, now = Date.now()) => ({ n: ((promo && promo.n) || 0) + 1, at: now });
