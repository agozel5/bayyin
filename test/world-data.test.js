// Bases d'autres pays : médicaments espagnols et américains, rappels américains, pays de l'utilisateur
import { test } from "node:test";
import assert from "node:assert/strict";
import { present, hasList } from "../public/lib/off.js";
import { medSource, medShardUrl, medFromShard, compositionFlags, withProductData } from "../public/lib/medicine.js";
import { isUpc } from "../public/lib/recalls.js";
import { regionOf, countryFilter, popularFile, POPULAR_COUNTRIES, OFF_COUNTRY, cleanCountry } from "../public/lib/country.js";
import { classify } from "../public/lib/rules.js";
import { gtinsIn, ean13 } from "../scripts/lib/meds.mjs";
import { shorten, rowOf } from "../scripts/build-medicaments-us.mjs";
import { ficheOf } from "../scripts/build-rappels-us.mjs";

test("médicaments : la base est choisie d'après le code-barres", () => {
  assert.deepEqual(medSource("3400932331536"), { src: "FR", key: "3400932331536", first: true });
  assert.equal(medSource("8470006650165").src, "ES");
  assert.deepEqual(medSource("0041260012914"), { src: "US", key: "41260012914", first: false });
  assert.deepEqual(medSource("041260012914").key, "41260012914");
  assert.equal(medSource("3017620422003"), null);
  assert.equal(medSource("96385074"), null);
  assert.equal(medShardUrl("3400932331536"), "https://bayyinapp.com/data/med/53.json");
  assert.equal(medShardUrl("8470006650165"), "https://bayyinapp.com/data/med-es/16.json");
  assert.equal(medShardUrl("0041260012914"), "https://bayyinapp.com/data/med-us/91.json");
});

test("code espagnol : 847000 + code national + clé (liste Bayer)", () => {
  for (const [cn, ean] of [["665016", "8470006650165"], ["654793", "8470006547939"], ["750992", "8470007509929"]]) assert.equal(ean13("847000" + cn), ean);
});

const us = (comp, route = "oral") => present(medFromShard("0041260012914", { 41260012914: ["Ibuprofen", route, "Lab", "id", comp, route] }));
test("médicament américain : le verdict s'appuie sur la composition", () => {
  const p = us("FD&C green #3, gelatin, polyethylene glycol, sorbitol");
  assert.equal(p.verdict.status, "mashbouh");
  assert.deepEqual(p.verdict.flags.map((f) => f.id), ["gelatine"]);
  assert.match(p.offUrl, /dailymed/);
  assert.equal(us("hypromellose, magnesium stearate").verdict.status, "halal_probable");
  assert.equal(us("alcohol, water, sucrose").verdict.status, "halal_probable");
  assert.deepEqual(us("alcohol, water").verdict.flags.map((f) => f.id), ["med_ethanol"]);
});
test("composition : pas de fausse alerte", () => {
  const ids = (s, r = "oral") => compositionFlags(s, r).map((f) => f.id);
  assert.deepEqual(ids("benzyl alcohol, cetyl alcohol, polyvinyl alcohol"), []);
  assert.deepEqual(ids("indigo carmine, water"), []);
  assert.deepEqual(ids("fish gelatin"), []);
  assert.deepEqual(ids("alcohol", "topical"), []);
  assert.deepEqual(ids("heparin sodium, water"), ["med_porcin"]);
  assert.deepEqual(ids("carmine, shellac"), ["e120", "e904"]);
});
test("dentifrice ou déodorant américain : fiche cosmétique", () => {
  const p = us("water, glycerin, alcohol", "dental");
  assert.equal(p.kind, "beauty");
  assert.ok(p.ingredients.includes("glycerin"));
  const m = medFromShard("0041260012914", { 41260012914: ["Gel", "topical", "Lab", "id", "water", "topical"] });
  assert.equal(withProductData(m, { image_front_url: "x", product_name: "Mon gel", ingredients_text: "" }).ingredients_text, "water");
});
test("médicament espagnol : une gélule est douteuse, un comprimé reste non déterminé", () => {
  const es = (form) => present(medFromShard("8470006650165", { 8470006650165: ["X", form, "Bayer", "1"] })).verdict.status;
  assert.equal(es("cápsula dura"), "mashbouh");
  assert.equal(es("comprimido"), "inconnu");
});

test("additifs écrits en toutes lettres, dans plusieurs langues", () => {
  for (const s of ["sucre, carmins", "sugar, cochineal extract", "Zucker, Karmin", "azúcar, cochinilla", "suiker, karmijn", "zucchero, cocciniglia"])
    assert.ok(classify({ ingredients_text: s }).flags.some((f) => f.id === "e120"), s);
  assert.equal(classify({ ingredients_text: "sugar, indigo carmine" }).flags.length, 0);
});

test("rappels américains : codes-barres vérifiés par leur clé", () => {
  assert.deepEqual(gtinsIn("chips, UPC 7 41643 05576 6, 9 retail units"), ["741643055766"]);
  assert.deepEqual(gtinsIn("UPC: 8-12017-00903"), []);
  assert.deepEqual(gtinsIn("Lot 741643055766"), []);
  assert.deepEqual(gtinsIn("UPC 741643055767"), []);
  assert.equal(isUpc("0741643055766"), true);
  assert.equal(isUpc("3017620422003"), false);
  assert.equal(isUpc("96385074"), false);
  assert.equal(ficheOf({ status: "Ongoing", recall_number: "H-1", recall_initiation_date: "20260225" }).f, "");
  assert.equal(ficheOf({ status: "Terminated", termination_date: "20260605" }).f, "2026-06-05");
});
test("composition raccourcie sans perdre la gélatine", () => {
  const long = "water sucrose ".repeat(1) + Array.from({ length: 400 }, (_, i) => `ingredient${i}`).join(" ") + " gelatin";
  assert.match(shorten(long, 900), /gelatin/);
  assert.equal(rowOf({ openfda: { brand_name: ["ADVIL"], route: ["ORAL"] }, inactive_ingredient: ["Inactive ingredients: gelatin"] })[4], "gelatin");
});

test("pays : région du téléphone, repli", () => {
  assert.equal(regionOf("fr-BE"), "BE");
  assert.equal(regionOf("ar-Latn-MA"), "MA");
  assert.equal(regionOf("fr"), null);
  assert.equal(cleanCountry(undefined), "FR");
  assert.equal(countryFilter("DE"), "&countries_tags=en:germany");
  assert.equal(countryFilter("ZZ"), "");
  assert.equal(popularFile("FR"), "popular.json");
  assert.equal(popularFile("LU"), "popular/BE.json");
  for (const c of POPULAR_COUNTRIES) assert.ok(OFF_COUNTRY[c]);
  assert.equal(hasList({ ingredients_text_de: "Zucker" }), true);
  assert.equal(hasList({ product_name: "x", ingredients_tags: [] }), false);
});
