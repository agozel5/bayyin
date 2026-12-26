// Classements des autres pays -> public/data/rankings/XX/<rayon>.json (+ index.json)
//
// Mêmes règles que build-rankings.mjs (France), pour les rayons alimentaires : produits les plus scannés du pays,
// avec ingrédients et note, sans ceux qui sont haram avec les réglages par défaut. Les produits viennent du
// fichier préparé par build-popular-world.py (variable RANK_FILE). Cosmétiques : trop peu de fiches par pays,
// l'app garde le classement commun.

import { mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { FIELDS, present } from "../public/lib/off.js";
import { ingredientsText } from "../public/lib/rules.js";

const OUT = new URL("../public/data/rankings/", import.meta.url);
const KEEP = 40;
const KEYS = FIELDS.split(",").filter((k) => !/^image_(front_url|ingredients_url|nutrition_url)$|^states_tags$|^emb_codes/.test(k));
const { ranks, products } = JSON.parse(await readFile(process.env.RANK_FILE, "utf8"));

for (const [cc, cats] of Object.entries(ranks)) {
  const index = { updated: new Date().toISOString().slice(0, 10), country: cc, categories: {} };
  const files = {};
  for (const [id, codes] of Object.entries(cats)) {
    const ranked = codes.map((c) => products[c])
      .filter((p) => p && ingredientsText(p) && (p.product_name || p.product_name_fr))
      .map((p) => ({ p, shown: present(p) }))
      .filter(({ shown }) => shown.verdict.status !== "haram" && shown.health && shown.health.score && typeof shown.health.score.score === "number")
      .sort((a, b) => b.shown.health.score.score - a.shown.health.score.score)
      .slice(0, KEEP)
      .map(({ p }) => Object.fromEntries(KEYS.filter((k) => p[k] !== undefined && p[k] !== "").map((k) => [k, p[k]])));
    if (ranked.length < 8) continue; // rayon trop peu renseigné : l'app montre le classement commun
    files[id] = ranked;
    index.categories[id] = ranked.length;
  }
  console.log(cc, Object.keys(files).length, "rayons");
  const dir = new URL(`${cc}/`, OUT);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const [id, list] of Object.entries(files)) await writeFile(new URL(`${id}.json`, dir), JSON.stringify(list));
  await writeFile(new URL("index.json", dir), JSON.stringify(index));
}
