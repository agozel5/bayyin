// Médicaments vendus aux États-Unis -> public/data/med-us/NN.json
//   { "<UPC sans zéros de tête>": [nom, forme, laboratoire, set id DailyMed, composition, voie] }
//
// Source : openFDA, notices des médicaments (FDA, domaine public). 14 archives d'environ 130 Mo, lues une par une.
// On garde les notices qui donnent le code UPC de la boîte et une composition (rubrique « Inactive ingredient »,
// sinon la liste structurée des ingrédients).

import { mkdir, writeFile, rm, readFile, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson, validGtin } from "./lib/meds.mjs";
import { compositionFlags } from "../public/lib/medicine.js";

const OUT = new URL("../public/data/med-us/", import.meta.url);
const clip = (s, n) => (s.length > n ? s.slice(0, s.lastIndexOf(" ", n)) + "…" : s);
const one = (x) => String(Array.isArray(x) ? x.join(" ") : x || "").replace(/\s+/g, " ").trim();
const title = (s) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s-])\S/g, (c) => c.toUpperCase()) : s);

/** Composition lisible d'une notice */
export function compositionOf(r) {
  const text = one(r.inactive_ingredient).replace(/^(\W*(other )?(inactive|non-?medicinal) (ingredients?|components?)\W*)+/i, "").trim();
  const list = one(r.spl_product_data_elements);
  // Rubrique absente ou vide : la liste structurée, en minuscules (elle répète le nom et le principe actif)
  if (text.length > 3) return text;
  // Plusieurs dosages : le nom revient, puis la même liste. On s'arrête à la répétition si elle n'apprend rien.
  return shorten(list.toLowerCase(), 900);
}
/** Raccourcit une composition sans jamais perdre un point relevé par l'analyse (gélatine, carmin…) */
export function shorten(s, max) {
  const ids = (x) => compositionFlags(x, "oral").map((f) => f.id).sort().join();
  const all = ids(s);
  const words = s.split(" ");
  const seen = new Set(), kept = [];
  for (let i = 0; i < words.length; i++) {
    // suite de quatre mots déjà lue : répétition d'un autre dosage
    const k = words.slice(i, i + 4).join(" ");
    if (i + 4 <= words.length && seen.has(k)) { i += 3; continue; }
    seen.add(k); kept.push(words[i]);
  }
  const uniq = kept.join(" ");
  let out = ids(uniq) === all ? uniq : s;
  while (max < out.length && ids(clip(out, max)) !== all) max *= 2;
  return clip(out, max);
}
export function rowOf(r) {
  const o = r.openfda || {};
  const comp = compositionOf(r);
  if (!comp) return null;
  const name = title(one((o.brand_name || [])[0] || (o.generic_name || [])[0]));
  if (!name) return null;
  const route = [...new Set(o.route || [])].join(", ").toLowerCase();
  return [clip(name, 120), route, clip(one((o.manufacturer_name || [])[0]), 80), r.set_id || r.id || "", shorten(comp, 900), route];
}

async function main() {
  const meta = (await readJson("https://api.fda.gov/download.json")).results.drug.label;
  const work = join(tmpdir(), "bayyin-med-us");
  const found = new Map(); // code -> { at, row }
  let read = 0;
  for (const part of meta.partitions) {
    await rm(work, { recursive: true, force: true });
    await mkdir(work, { recursive: true });
    execFileSync("curl", ["-sSfL", "--retry", "4", "-o", join(work, "p.zip"), part.file], { stdio: "inherit", timeout: 15 * 60000 });
    execFileSync("unzip", ["-qo", join(work, "p.zip"), "-d", work], { stdio: "inherit" });
    for (const f of (await readdir(work)).filter((x) => x.endsWith(".json"))) {
      // Fichier plus long que la taille maximale d'une chaîne : on le lit en mémoire, notice par notice
      const buf = await readFile(join(work, f));
      for (const r of records(buf)) {
        read++;
        const upc = ((r.openfda || {}).upc || []).filter(validGtin);
        if (!upc.length) continue;
        const row = rowOf(r);
        if (!row) continue;
        for (const u of upc) {
          const k = u.replace(/^0+/, "");
          if (k.length < 10 || k.length > 12) continue;
          const old = found.get(k);
          if (!old || old.at < (r.effective_time || "")) found.set(k, { at: r.effective_time || "", row });
        }
      }
    }
    console.log(`${part.display_name} : ${read} notices lues, ${found.size} codes`);
  }
  await rm(work, { recursive: true, force: true });
  if (found.size < 15000) throw new Error(`Trop peu de médicaments (${found.size}) : rien n'est écrit.`);
  const shards = Array.from({ length: 100 }, () => ({}));
  for (const [k, { row }] of [...found].sort((a, b) => (a[0] < b[0] ? -1 : 1))) shards[Number(k.slice(-3, -1))][k] = row;
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (let i = 0; i < 100; i++) await writeFile(new URL(`${String(i).padStart(2, "0")}.json`, OUT), JSON.stringify(shards[i]));
  await writeFile(new URL("README.md", OUT), "# Médicaments vendus aux États-Unis\n\nSource : openFDA / DailyMed (U.S. Food and Drug Administration), domaine public.\nConstruit par scripts/build-medicaments-us.mjs.\n");
  console.log(`${found.size} boîtes enregistrées.`);
}

/** Objets du tableau « results », lus un par un (accolades équilibrées, chaînes ignorées) */
export function* records(buf) {
  let i = buf.indexOf('"results"');
  if (i < 0) return;
  i = buf.indexOf("[", i);
  let depth = 0, start = 0, str = false;
  for (; i < buf.length; i++) {
    const c = buf[i];
    if (str) { if (c === 92) i++; else if (c === 34) str = false; continue; }
    if (c === 34) str = true;
    else if (c === 123) { if (!depth++) start = i; }
    else if (c === 125 && !--depth) yield JSON.parse(buf.toString("utf8", start, i + 1));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
