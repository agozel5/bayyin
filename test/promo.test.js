import test from "node:test";
import assert from "node:assert/strict";
import { promoDue, promoNext, PROMO_GAP } from "../mobile/src/promo.js";

const now = 2e12, base = { locked: true, scans: 10, fresh: true, now };
test("Premium : fenêtre au 10e produit, jamais à l'ouverture, ni pour un abonné, ni le jour de la demande d'avis", () => {
  assert.equal(promoDue(base), "sheet");
  assert.equal(promoDue({ ...base, scans: 9 }), null);
  assert.equal(promoDue({ ...base, fresh: false }), null);
  assert.equal(promoDue({ ...base, locked: false }), null);
  assert.equal(promoDue({ ...base, reviewAsked: now - 3600e3 }), null);
});
test("Premium : carte 30 jours après, trois rappels au plus", () => {
  let promo = promoNext(null, now);
  assert.equal(promoDue({ ...base, promo }), null);
  assert.equal(promoDue({ ...base, promo, fresh: false, now: now + PROMO_GAP }), "card");
  promo = promoNext(promo, now + PROMO_GAP);
  assert.equal(promoDue({ ...base, promo, now: now + PROMO_GAP + 1 }), null);
  assert.equal(promoDue({ ...base, promo, now: now + 2 * PROMO_GAP }), "card");
  promo = promoNext(promo, now + 2 * PROMO_GAP);
  assert.equal(promoDue({ ...base, promo, now: now + 99 * PROMO_GAP }), null);
});
