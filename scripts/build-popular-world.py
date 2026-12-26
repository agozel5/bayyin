# Produits populaires des autres pays -> public/data/popular/XX.json (hors connexion), et produits de chaque
# rayon par pays, écrits dans un fichier de travail pour scripts/build-rankings-world.mjs (classements).
#
# Les 1 000 produits les plus scannés de chaque pays, au même format que popular.json (France).
# La recherche d'Open Food Facts étant souvent saturée, on lit l'export complet (fichier Parquet publié
# chaque nuit par Open Food Facts) : une seule lecture pour tous les pays, seulement les colonnes utiles.
# Données : Open Food Facts, licence ODbL. Nécessite « pip install duckdb ».
import datetime, json, os, re, subprocess, sys, tempfile
import duckdb

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "data", "popular")
URL = "https://huggingface.co/datasets/openfoodfacts/product-database/resolve/main/food.parquet"
KEEP = 1000
# Pays et champs : mêmes listes que l'app (public/lib/country.js et off.js)
js = "import('./public/lib/country.js').then(async c => { const o = await import('./public/lib/off.js');" \
     "console.log(JSON.stringify({ c: c.POPULAR_COUNTRIES.filter(x => x !== 'FR').map(x => [x, c.countryTag(x)]), f: o.FIELDS.split(','), r: (await import('./public/lib/rankings.js')).RANK_CATEGORIES.filter(x => x.kind === 'food').map(x => [x.id, x.tags]) })) })"
conf = json.loads(subprocess.check_output(["node", "-e", js], cwd=ROOT))
FIELDS = set(conf["f"])
TAGS = dict(conf["c"])

work = tempfile.mkdtemp()
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(work, "food.parquet")
if len(sys.argv) < 2:  # environ 8 Go ; bien plus rapide que la lecture à distance, colonne par colonne
    subprocess.run(["curl", "-sSfL", "--retry", "5", "-C", "-", "-o", src, URL], check=True, timeout=40 * 60)
db = duckdb.connect(os.path.join(work, "off.db"))
db.execute("set preserve_insertion_order=false; set memory_limit='4GB'; set threads=2")
db.execute("create table idx as select code, unique_scans_n n, countries_tags c, categories_tags k from read_parquet(?) where unique_scans_n > 0 and not coalesce(obsolete, false)", [src])
picks = {}
for cc, tag in TAGS.items():
    # Il faut un nom et une liste d'ingrédients pour donner un avis : on en prend un peu plus, triés ensuite
    picks[cc] = [r[0] for r in db.execute("select code from idx where list_contains(c, ?) order by n desc, code limit ?", [tag, KEEP * 2]).fetchall()]
    print(cc, len(picks[cc]), flush=True)
# Rayons : les 300 produits les plus scannés de chaque rayon dans chaque pays
ranks = {cc: {rid: [r[0] for r in db.execute("select code from idx where list_contains(c, ?) and list_has_any(k, ?::varchar[]) order by n desc, code limit 300", [tag, tags]).fetchall()]
              for rid, tags in conf["r"]} for cc, tag in TAGS.items()}
db.execute("create table want(code varchar primary key)")
db.executemany("insert into want values (?)", [[c] for c in sorted({c for l in picks.values() for c in l} | {c for d in ranks.values() for l in d.values() for c in l})])
PLAIN = [k for k in ("code", "brands", "quantity", "lang", "ingredients_tags", "additives_tags", "ingredients_analysis_tags", "labels", "labels_tags",
         "nutriscore_grade", "nutriscore_score", "nova_group", "allergens_tags", "traces_tags", "categories_tags", "compared_to_category",
         "states_tags", "emb_codes", "emb_codes_tags", "brands_tags", "origins_tags") if k in FIELDS]
rows = db.execute(f"select {', '.join(PLAIN)}, product_name, ingredients_text, images, nutriments from read_parquet(?) where code in (select code from want)", [src])
cols = [d[0] for d in rows.description]


def image(code, images, kind, lang, size):
    found = {i["key"]: i for i in images or [] if i.get("key", "").startswith(kind + "_")}
    i = found.get(f"{kind}_{lang}") or next(iter(found.values()), None)
    if not i or not i.get("rev"):
        return None
    c = code.zfill(13)
    return f"https://images.openfoodfacts.org/images/products/{c[:3]}/{c[3:6]}/{c[6:9]}/{c[9:]}/{i['key']}.{i['rev']}.{size}.jpg"


def slim(r):
    p = {k: r[k] for k in PLAIN if r[k] not in (None, "", [])}
    for field in ("product_name", "ingredients_text"):
        for x in r[field] or []:
            key = field if x["lang"] == "main" else f"{field}_{x['lang']}"
            if x["text"] and key in FIELDS:
                p[key] = x["text"]
    for kind in ("front", "ingredients", "nutrition"):
        u = image(p["code"], r["images"], kind, r["lang"], 400)
        if u:
            p[f"image_{kind}_url"] = u
            if kind == "front":
                p["image_front_small_url"] = re.sub(r"400\.jpg$", "200.jpg", u)
    p["nutriments"] = {f"{n['name']}_100g": round(n["100g"], 4) for n in r["nutriments"] or [] if n.get("100g") is not None}
    if "categories_tags" in p:
        p["categories_tags"] = p["categories_tags"][-8:]
    return p


products = {}
while True:
    chunk = rows.fetchmany(500)
    if not chunk:
        break
    for row in chunk:
        p = slim(dict(zip(cols, row)))
        products[p["code"]] = p
print(len(products), "fiches lues", flush=True)

os.makedirs(OUT, exist_ok=True)
done = 0
for cc, codes in picks.items():
    have = [products[c] for c in codes if c in products and products[c].get("product_name")]
    full = [p for p in have if any(k.startswith("ingredients_text") for k in p)]
    best = full[:KEEP]
    if len(best) < 100:
        print(cc, "trop peu de produits, fichier précédent gardé")
        continue
    with open(os.path.join(OUT, f"{cc}.json"), "w", encoding="utf8") as f:
        json.dump({"updated": datetime.date.today().isoformat(), "country": cc, "products": best}, f, ensure_ascii=False, separators=(",", ":"))
    done += 1
    print(cc, len(best), "produits", flush=True)
if os.environ.get("RANK_FILE"):
    with open(os.environ["RANK_FILE"], "w", encoding="utf8") as f:
        json.dump({"ranks": ranks, "products": products}, f, ensure_ascii=False)
if not done:
    sys.exit("Aucun pays mis à jour.")
