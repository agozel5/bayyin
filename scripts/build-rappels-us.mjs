// Rappels alimentaires américains (openFDA, FDA, domaine public) -> public/data/rappels-us/
// Même format que RappelConso (voir build-rappels.mjs). Seuls les rappels qui donnent un code-barres
// à la clé de contrôle exacte sont gardés : environ quatre sur dix.

import { mkdir, writeFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { readJson, gtinsIn } from "./lib/meds.mjs";

const OUT = new URL("../public/data/rappels-us/", import.meta.url);
const KEEP_MONTHS = 24;
const iso = (d) => (/^\d{8}$/.test(d || "") ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : "");
const clip = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
export const bare = (g) => String(g).replace(/^0+/, "");

export function ficheOf(r) {
  // « Terminated » sans date de fin : on prend la date de publication, le rappel n'est plus en cours
  const over = r.status && r.status !== "Ongoing";
  return {
    id: r.recall_number, d: iso(r.recall_initiation_date) || iso(r.report_date), n: clip(r.product_description, 120), b: clip(r.recalling_firm, 60),
    c: "", m: clip(r.reason_for_recall, 300), r: "", a: "", f: over ? iso(r.termination_date) || iso(r.report_date) : "",
    u: r.event_id ? `https://www.accessdata.fda.gov/scripts/ires/?Event=${r.event_id}` : "", i: "",
  };
}

async function main() {
  const since = new Date();
  since.setMonth(since.getMonth() - KEEP_MONTHS);
  const day = (d) => d.toISOString().slice(0, 10).replace(/-/g, "");
  const base = `https://api.fda.gov/food/enforcement.json?search=report_date:[${day(since)}+TO+${day(new Date())}]&limit=1000`;
  const rows = [];
  for (let skip = 0; ; skip += 1000) {
    const d = await readJson(`${base}&skip=${skip}`);
    rows.push(...d.results);
    if (rows.length >= d.meta.results.total || !d.results.length) break;
  }
  const fiches = new Map(), byGtin = new Map();
  for (const r of rows) {
    const codes = gtinsIn(`${r.product_description || ""} ${r.code_info || ""}`).map(bare).filter((g) => g.length >= 9);
    const f = ficheOf(r);
    if (!codes.length || !f.id || !f.d) continue;
    fiches.set(f.id, f);
    for (const g of codes) (byGtin.get(g) || byGtin.set(g, new Set()).get(g)).add(f.id);
  }
  console.log(`${rows.length} rappels lus, ${fiches.size} avec code-barres, ${byGtin.size} codes`);
  if (fiches.size < 100) throw new Error("Trop peu de rappels : rien n'est écrit.");
  const list = (ids) => [...ids].map((id) => fiches.get(id)).sort((a, b) => (a.d < b.d ? 1 : -1));
  const shards = Array.from({ length: 100 }, () => ({}));
  const recent = { fiches: {}, gtins: {} };
  const limit = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  for (const [g, ids] of [...byGtin].sort()) {
    shards[Number(g.slice(-2))][g] = list(ids);
    for (const f of list(ids)) if (f.d >= limit) { recent.fiches[f.id] = f; (recent.gtins[g] ||= []).push(f.id); }
  }
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (let i = 0; i < 100; i++) await writeFile(new URL(`${String(i).padStart(2, "0")}.json`, OUT), JSON.stringify(shards[i]));
  await writeFile(new URL("recent.json", OUT), JSON.stringify(recent));
  await writeFile(new URL("README.md", OUT), "# Rappels alimentaires américains\n\nSource : openFDA (U.S. Food and Drug Administration), domaine public.\nConstruit chaque nuit par scripts/build-rappels-us.mjs.\n");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e); process.exit(1); });
