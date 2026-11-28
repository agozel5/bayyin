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

test("allergies : lues dans le texte quand la fiche n'en déclare pas (photo d'étiquette)", async () => {
  const { allergensFromText, checkProfile } = await import("../public/lib/profile.js");
  assert.deepEqual(allergensFromText("Farine de blé, beurre, oeufs, sucre. Peut contenir des traces de noisettes."),
    { contains: ["en:gluten", "en:milk", "en:eggs"], traces: ["en:nuts"] });
  assert.deepEqual(allergensFromText("Sans gluten : farine de riz, lait de coco, noix de muscade"), { contains: [], traces: [] });
  const r = checkProfile({ code: "local-1", local: true, ingredients_text: "Farine de blé, beurre. Traces de noisettes." }, { flags: [] }, { allergens: ["en:nuts", "en:milk"] });
  assert.equal(r.alert, "no");
  assert.deepEqual([r.contains, r.traces], [["en:milk"], ["en:nuts"]]);
  // Allergènes déclarés par la fiche : ils priment
  const d = checkProfile({ allergens_tags: ["en:gluten"], ingredients_text: "lait" }, { flags: [] }, { allergens: ["en:milk"] });
  assert.equal(d.alert, null);
});
