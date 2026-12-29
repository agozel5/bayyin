import { test } from "node:test";
import assert from "node:assert/strict";
import { SCHOOL_VIEWS, FOUR_SCHOOLS, BOOKS, refText } from "../public/lib/schools.js";
import { TEXT_RULES, SCHOOLS, TOPIC_OF } from "../public/lib/rules.js";
import { DICTS } from "../public/lib/i18n.js";

test("chaque sujet débattu donne la position des quatre écoles, avec des livres connus et un lien", () => {
  const rules = new Set(TEXT_RULES.map((r) => r.id));
  for (const [id, v] of Object.entries(SCHOOL_VIEWS)) {
    assert.ok(rules.has(id), `règle inconnue ${id}`);
    assert.match(v.compare.url, /^https:\/\//);
    for (const s of FOUR_SCHOOLS) {
      const [d, refs, note] = v[s];
      assert.ok(`decision.${d}` in DICTS.fr, `${id} ${s}`);
      if (note) assert.ok(`schools.n.${note}` in DICTS.fr);
      for (const [b] of refs) assert.ok(BOOKS[b], `livre inconnu ${b}`);
      assert.ok(!refText(refs, "ar").includes("undefined"));
    }
  }
});

test("une position affichée ne contredit pas le verdict de l'école", () => {
  for (const [id, v] of Object.entries(SCHOOL_VIEWS)) for (const s of FOUR_SCHOOLS) {
    const [d, , note] = v[s], set = SCHOOLS[s][TOPIC_OF[id]];
    if (d === "permis" && !note) assert.equal(set, "permis", `${id} ${s}`);
    if (d === "interdit") assert.notEqual(set, "permis", `${id} ${s}`);
  }
});
