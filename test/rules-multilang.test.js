import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, SCHOOLS, DEFAULT_PREFS } from "../public/lib/rules.js";
import { additivesFromText } from "../public/lib/ocr.js";

const v = (txt, school = "hanafi") => classify(
  { code: "3000000000000", ingredients_text: txt, additives_tags: additivesFromText(txt), labels_tags: [], categories_tags: [] },
  { ...DEFAULT_PREFS, school, topics: SCHOOLS[school] });
const ids = (r) => r.flags.map((f) => f.id);

test("porc, alcool, gélatine, présure en espagnol, italien, néerlandais, allemand, indonésien", () => {
  for (const t of ["Carne de cerdo, sal", "Farina, strutto, sale", "Varkensvlees, zout", "Schinken, Salz", "Daging babi, garam"]) assert.equal(v(t).status, "haram", t);
  for (const t of ["Farina, birra", "Mout, bier", "Rindfleisch, Wein", "Ternera, vino tinto"]) assert.ok(ids(v(t)).includes("alcool"), t);
  assert.ok(ids(v("Azúcar, gelatina")).includes("gelatine"));
  assert.ok(ids(v("Leche, sal, cuajo")).includes("presure"));
  assert.ok(!ids(v("Leche, sal, cuajo microbiano")).includes("presure"));
});

test("pas de faux positif : champignons porcini, vinaigres, sans alcool, beurre clarifié, arôme", () => {
  for (const t of ["Riso, funghi porcini, sale", "Aceto di vino, sale", "Wijnazijn, suiker", "Weinessig, Zucker", "Cerveza sin alcohol", "Butterschmalz, Salz", "Mi, bumbu rasa ayam", "Jamón de pavo, sal"]) {
    const r = ids(v(t));
    assert.ok(!r.includes("porc") && !r.includes("alcool"), `${t} : ${r}`);
  }
  // Vinaigre de vin : impur pour les chaféites
  assert.equal(v("Tomate, vinagre de vino, sal", "shafii").status, "haram");
});

test("additifs écrits en toutes lettres (photo d'étiquette)", () => {
  assert.ok(ids(v("Lait, croûte : colorants carmins")).includes("e120"));
  assert.ok(!additivesFromText("Sucre, colorant : laque aluminique de E133").includes("en:e904"));
  assert.equal(v("Farine, mono- et diglycérides d'acides gras").status, "mashbouh");
  assert.equal(v("Farine, mono- et diglycérides d'acides gras végétaux").status, "halal_probable");
});
