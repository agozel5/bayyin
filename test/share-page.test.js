// Page d'un produit partagé (public/p.html) : textes complets, sécurité et liens.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEXTS } from "../public/p-texts.js";
import { DICTS } from "../public/lib/i18n.js";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("page de partage : tous les textes existent dans les 12 langues de l'app", () => {
  assert.deepEqual(Object.keys(TEXTS).sort(), Object.keys(DICTS).sort());
  const keys = Object.keys(TEXTS.fr).sort();
  for (const [l, d] of Object.entries(TEXTS)) {
    assert.deepEqual(Object.keys(d).sort(), keys, l);
    for (const [k, v] of Object.entries(d)) assert.ok(v.trim(), `${l}.${k}`);
  }
});

test("page de partage : l'accueil y renvoie, l'app partage cette adresse, le lien ne révèle pas l'école", () => {
  assert.match(read("public/index.html"), /<script src="go\.js"><\/script>/);
  assert.match(read("public/go.js"), /p\.html\?p=/);
  assert.match(read("mobile/src/components/ShareCard.js"), /p\.html\?p=\$\{encodeURIComponent\(code\)\}`/);
  assert.doesNotMatch(read("mobile/src/components/ShareCard.js"), /shareUrl[^\n]*(school|topics|prefs)/);
  assert.doesNotMatch(read("public/p.js"), /innerHTML/); // noms et ingrédients viennent d'une base publique
});
