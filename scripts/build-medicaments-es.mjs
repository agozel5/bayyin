// Médicaments vendus en Espagne -> public/data/med-es/NN.json
//   { "<EAN-13>": [nom, forme, laboratoire, nregistro] }
//
// Source : API publique CIMA de l'AEMPS (réutilisation libre en citant la source). Le code-barres d'une boîte
// est 847000 + code national (6 chiffres) + clé. CIMA ne publie que les excipients à déclaration obligatoire
// (ni gélatine ni carmin) : on garde donc la forme, comme pour la France.

import { mkdir, writeFile, rm } from "node:fs/promises";
import { ean13, readJson } from "./lib/meds.mjs";

const OUT = new URL("../public/data/med-es/", import.meta.url);
const API = "https://cima.aemps.es/cima/rest/";

async function all(path) {
  const rows = [];
  for (let page = 1; ; page++) {
    const d = await readJson(`${API}${path}?comerc=1&pagina=${page}`);
    const list = (d && d.resultados) || [];
    rows.push(...list);
    if (!list.length || rows.length >= d.totalFilas) return rows;
  }
}

const meds = new Map((await all("medicamentos")).map((m) => [m.nregistro, m]));
const packs = await all("presentaciones");
console.log(`${meds.size} médicaments, ${packs.length} présentations`);
if (packs.length < 10000 || meds.size < 8000) throw new Error("Réponse incomplète : rien n'est écrit.");

const shards = Array.from({ length: 100 }, () => ({}));
let n = 0;
for (const p of packs) {
  if (!/^\d{6}$/.test(p.cn || "")) continue;
  const m = meds.get(p.nregistro) || {};
  const form = ((m.formaFarmaceutica && m.formaFarmaceutica.nombre) || "").toLowerCase();
  const code = ean13("847000" + p.cn);
  shards[Number(code.slice(-3, -1))][code] = [String(p.nombre || m.nombre || "").trim(), form, String(p.labtitular || "").trim(), p.nregistro];
  n++;
}
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (let i = 0; i < 100; i++) await writeFile(new URL(`${String(i).padStart(2, "0")}.json`, OUT), JSON.stringify(shards[i]));
await writeFile(new URL("README.md", OUT), "# Médicaments vendus en Espagne\n\nSource : CIMA, Agencia Española de Medicamentos y Productos Sanitarios (AEMPS).\nConstruit par scripts/build-medicaments-es.mjs.\n");
console.log(`${n} boîtes enregistrées.`);
