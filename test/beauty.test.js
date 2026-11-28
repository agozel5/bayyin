import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyBeauty, BEAUTY_RULES } from "../public/lib/beauty.js";
import { classifyMedicine, isMedicineCode, medShard, medicineRaw } from "../public/lib/medicine.js";
import { checkProfile, PROFILE_ALLERGENS } from "../public/lib/profile.js";
import { present, classifyAny } from "../public/lib/off.js";
import { SCHOOLS, classify } from "../public/lib/rules.js";
import { DICTS } from "../public/lib/i18n.js";

const beauty = (ingredients_text, extra = {}) => ({ code: "3600523000000", kind: "beauty", ingredients_text, ...extra });
const ids = (v) => v.flags.map((f) => f.id);

test("cosmétique : les alcools gras ne sont pas de l'alcool", () => {
  const v = classifyBeauty(beauty("Aqua, Cetearyl Alcohol, Glycerin, Stearyl Alcohol, Benzyl Alcohol, Parfum"));
  assert.equal(v.status, "halal_probable");
  assert.deepEqual(ids(v), []);
});

test("cosmétique : alcool dénaturé suit le réglage alcool_cosmetique", () => {
  const p = beauty("Alcohol Denat., Aqua, Parfum, Linalool");
  assert.equal(classifyBeauty(p, { topics: SCHOOLS.standard }).status, "halal_probable");
  assert.deepEqual(ids(classifyBeauty(p, { topics: SCHOOLS.standard })), ["cosm_alcool"]);
  assert.equal(classifyBeauty(p, { topics: SCHOOLS.shafii }).status, "halal_probable");
  assert.equal(classifyBeauty(p, { topics: SCHOOLS.maliki }).status, "mashbouh");
  assert.equal(classifyBeauty(p, { topics: { ...SCHOOLS.standard, alcool_cosmetique: "interdit" } }).status, "haram");
});

test("cosmétique : suif, porc, collagène, carmin", () => {
  assert.equal(classifyBeauty(beauty("Sodium Tallowate, Aqua, Glycerin")).status, "halal_probable"); // savon : transformation
  assert.equal(classifyBeauty(beauty("Sodium Tallowate, Aqua, Glycerin"), { topics: SCHOOLS.shafii }).status, "mashbouh");
  assert.equal(classifyBeauty(beauty("Talc, CI 75470"), { topics: SCHOOLS.hanafi }).status, "mashbouh"); // carmin sur la peau : au plus douteux
  assert.equal(classifyBeauty(beauty("Aqua, Hydrolyzed Porcine Collagen")).status, "haram");
  assert.deepEqual(ids(classifyBeauty(beauty("Aqua, Marine Collagen"))), []);
  assert.deepEqual(ids(classifyBeauty(beauty("Talc, CI 75470, Mica"))), ["cosm_carmin"]);
});

test("cosmétique végan : pas de signalement animal", () => {
  const v = classifyBeauty(beauty("Aqua, Collagen, Keratin", { labels_tags: ["en:vegan"] }));
  assert.deepEqual(ids(v), []);
});

test("cosmétique sans ingrédients : non déterminé", () => {
  assert.equal(classifyBeauty(beauty("")).status, "inconnu");
});

test("médicament : code CIP13 et répartition en fichiers", () => {
  assert.ok(isMedicineCode("3400930000000"));
  assert.ok(!isMedicineCode("3017620422003"));
  assert.equal(medShard("3400936404816"), "81");
});

test("médicament : gélule douteuse, comprimé non déterminé, sirop en information", () => {
  const raw = (form) => medicineRaw("3400936404816", ["X 500 mg", form, "Labo", "60000000"]);
  assert.equal(classifyMedicine(raw("gélule")).status, "mashbouh");
  assert.equal(classifyMedicine(raw("gélule végétale")).status, "inconnu");
  assert.equal(classifyMedicine(raw("comprimé pelliculé")).status, "inconnu");
  const strict = { topics: { ...SCHOOLS.standard, gelatine: "interdit" } };
  assert.equal(classifyMedicine(raw("gélule"), strict).status, "mashbouh"); // jamais haram pour un médicament
  assert.equal(classifyMedicine(medicineRaw("3400936404816", ["HEPARINE SODIQUE 5000 UI", "solution injectable", "Labo", "1"])).status, "mashbouh");
  const sirop = classifyMedicine(raw("sirop"));
  assert.equal(sirop.status, "inconnu");
  assert.equal(sirop.flags[0].severity, "info");
  const p = present(raw("capsule molle"));
  assert.equal(p.kind, "medicine");
  assert.equal(p.verdict.status, "mashbouh");
  assert.match(p.offUrl, /medicament\/60000000\/extrait$/);
  assert.equal(classifyAny(p.raw).status, "mashbouh");
});

test("present garde le type cosmétique et recalcule avec classifyAny", () => {
  const p = present(beauty("Aqua, Hydrolyzed Collagen"));
  assert.equal(p.kind, "beauty");
  assert.equal(p.health.cosmetic, true); // note des ingrédients, pas de note nutritionnelle
  assert.equal(p.health.score.score, 100);
  assert.equal(classifyAny(p.raw).status, "mashbouh");
});

test("profil : allergènes, traces et régime", () => {
  const raw = { allergens_tags: ["en:milk", "en:gluten"], traces_tags: ["en:nuts"], ingredients_analysis_tags: ["en:non-vegan", "en:vegetarian"] };
  const v = classify(raw);
  assert.equal(checkProfile(raw, v, { allergens: [], diet: null }).alert, null);
  const a = checkProfile(raw, v, { allergens: ["en:milk", "en:nuts"], diet: null });
  assert.deepEqual(a.contains, ["en:milk"]);
  assert.deepEqual(a.traces, ["en:nuts"]);
  assert.equal(a.alert, "no");
  assert.equal(checkProfile(raw, v, { allergens: ["en:nuts"], diet: null }).alert, "maybe");
  assert.equal(checkProfile(raw, v, { allergens: [], diet: "vegetarian" }).alert, null);
  assert.equal(checkProfile(raw, v, { allergens: [], diet: "vegan" }).alert, "no");
  const meat = { ingredients_text: "porc, sel" };
  assert.equal(checkProfile(meat, classify(meat), { allergens: [], diet: "vegetarian" }).diet.level, "no");
});

test("traductions des cosmétiques, médicaments et allergènes du profil", () => {
  const keys = [
    ...BEAUTY_RULES.flatMap((r) => [`flag.${r.id}.label`, `flag.${r.id}.reason`]),
    "flag.med_gelule.label", "flag.med_gelule.reason", "flag.med_alcool.label", "flag.med_alcool.reason",
    "flag.med_porcin.label", "flag.med_porcin.reason", "flag.cosm_vernis.label", "flag.cosm_vernis.reason",
    "flag.boissons_desalcoolisees.label", "flag.boissons_desalcoolisees.reason", "note.cert_school",
    "note.vegan_beauty", "note.beauty_external", "note.med_excipients", "note.med_notice", "note.med_necessity",
    ...PROFILE_ALLERGENS.map((a) => `allergen.${a}`),
  ];
  assert.deepEqual(keys.filter((k) => !(k in DICTS.fr)), []);
});

test("cosmétique : autres origines animales (vison, émeu, cheval, escargot, bovin, requin)", () => {
  for (const txt of ["Aqua, Mink Oil, Parfum", "Emu Oil, Glycerin", "Horse Oil, Aqua", "Snail Secretion Filtrate, Aqua",
    "Aqua, Hydrolyzed Animal Protein", "Bovine Colostrum, Aqua", "Squalus Acanthias Liver Oil, Aqua"]) {
    assert.ok(ids(classifyBeauty(beauty(txt))).includes("cosm_animal"), txt);
  }
  // Pas de faux positif sur les ingrédients végétaux ou synthétiques courants
  for (const txt of ["Aqua, Squalane, Glycerin", "Aqua, Olea Europaea Fruit Oil, Tocopherol", "Aqua, Sodium Hyaluronate, Parfum"]) {
    assert.ok(!ids(classifyBeauty(beauty(txt))).includes("cosm_animal"), txt);
  }
});

test("OCR : un texte qui n'est pas une liste d'ingrédients est repéré", async () => {
  const { ingredientLike } = await import("../public/lib/ocr.js");
  const salade = "Ces produits sont cultivés en pleine terre tout au long de l'année. Après leur récolte, elles sont soigneusement triées, lavées puis mises en sachet dans une usine française. Cela vous offre de délicieuses salades, à assaisonner selon vos envies. Conditionné sous atmosphère protectrice. Scamark C.S. 90019 94859 IVRY-SUR-SEINE CEDEX";
  assert.equal(ingredientLike(salade), false);
  assert.equal(ingredientLike("Ingrédients : lait de vache pasteurisé, sel, ferments, coagulant fongique, colorant : rocou."), true);
  assert.equal(ingredientLike("Farine de blé, beurre 25%, sucre, oeufs frais, sel de Guérande, poudre à lever : carbonates de sodium."), true);
  assert.equal(ingredientLike("Aqua, Glycerin, Cetearyl Alcohol, Parfum, Sodium Benzoate, Limonene"), true);
  assert.equal(ingredientLike("مكونات: سكر، دقيق القمح، زيت نباتي"), true);
});
