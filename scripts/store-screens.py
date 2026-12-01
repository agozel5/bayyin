"""Captures App Store et Google Play : 8 écrans mis en scène à partir de la vraie app (version native, rendue en web).

Usage :
    cd mobile && npx expo export -p web --output-dir dist-web && cd ..
    python3 scripts/store-screens.py mobile/dist-web            # fr, en, ar, tr
    python3 scripts/store-screens.py mobile/dist-web fr en      # seulement ces langues
Sortie : docs/store/screenshots/<langue>/N-ios-6.9.jpg (1290 × 2796, 10 écrans, iPhone)
et N-android.jpg (1080 × 1920, 8 écrans, téléphone Android).
Les produits montrés sont figés dans docs/store/fixtures/demo-products.json (les classements changent chaque semaine).
Nécessite Playwright (Chromium) et Pillow.
"""
import base64, functools, http.server, io, json, re, socketserver, sys, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
PUB, STORE = ROOT / "public", ROOT / "docs" / "store"
CODES = {"halal": "3291980533795", "doubt": "3256224124870", "health": "6111250471695"}
MASTER = (STORE / "icon-master.svg").read_text()

# ---------- 1. Vues de l'app ----------

def products():
    out = {}
    for f in (PUB / "data" / "rankings").glob("*.json"):
        d = json.loads(f.read_text())
        if isinstance(d, list):
            for x in d:
                if isinstance(x, dict) and x.get("code"): out.setdefault(x["code"], x)
    out.update(json.loads((STORE / "fixtures" / "demo-products.json").read_text()))
    return out

def capture(b, port, lang, prods):
    """Vues brutes de l'app (390 × 844, densité 3) : accueil, fiches, réglage religieux, classement, additifs, commerces."""
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, color_scheme="light",
                        geolocation={"latitude": 48.8566, "longitude": 2.3522}, permissions=["geolocation"])
    ctx.add_init_script("try{localStorage.setItem('bayyin:settings', %s)}catch(e){}" % json.dumps(json.dumps({"lang": lang, "theme": "light", "onboarded": True, "toured": True})))
    cors = {"Access-Control-Allow-Origin": "*"}
    def prod(r):
        code = next((c for c in prods if "/" + c in r.request.url), None)
        r.fulfill(status=200, content_type="application/json", headers=cors, body=json.dumps({"status": 1, "product": {"code": code, **prods[code]}} if code else {"status": 0}))
    ctx.route(re.compile(r".*openfoodfacts\.org/api/v[0-9]/product/.*"), prod)
    def photo(r):
        digits = re.sub(r"\D", "", r.request.url.split("/images/products/")[1].split("/front")[0])
        f = STORE / "fixtures" / f"photo-{digits}.jpg"
        if f.exists(): r.fulfill(status=200, content_type="image/jpeg", headers=cors, body=f.read_bytes())
        else: r.continue_()
    ctx.route(re.compile(r".*images\.openfoodfacts\.org/images/products/.*"), photo)
    ctx.route(re.compile(r".*openbeautyfacts\.org/api/.*"), lambda r: r.fulfill(status=200, content_type="application/json", headers=cors, body='{"status":0}'))
    def local(sub):
        def h(r):
            f = PUB / "data" / sub / r.request.url.split(f"/data/{sub}/")[1].split("?")[0]
            r.fulfill(status=200 if f.exists() else 404, content_type="application/json", headers=cors, body=f.read_text() if f.exists() else "{}")
        return h
    ctx.route(re.compile(r".*/data/rankings/.*\.json.*"), local("rankings"))
    ctx.route(re.compile(r".*/data/places/.*\.json.*"), local("places"))
    p = ctx.new_page()
    errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    p.goto(f"http://127.0.0.1:{port}/"); p.wait_for_function("!!window.__bayyin", timeout=60000); p.wait_for_timeout(2500)
    ev, wait = p.evaluate, p.wait_for_timeout
    raw = {}
    snap = lambda k: raw.__setitem__(k, p.screenshot())
    boxes = {}
    def box(k, sel, pad):
        # Zone d'un élément visible (repéré par son testID), en px de l'app, avec une marge
        for el in p.locator(f'[data-testid="{sel}"]').all():
            bb = el.bounding_box()
            if bb and bb["width"] > 50 and 0 <= bb["y"] and bb["y"] + bb["height"] <= 844 and el.is_visible():
                boxes[k] = (max(0, bb["x"] - pad), max(0, bb["y"] - pad), min(390, bb["x"] + bb["width"] + pad), min(844, bb["y"] + bb["height"] + pad))
                return
        raise RuntimeError(f"élément {sel} introuvable ({lang})")
    ev("window.__bayyinSplash && window.__bayyinSplash(null)")
    for k in ("health", "doubt", "halal"):
        ev(f"window.__bayyin.openProduct('{CODES[k]}')"); wait(2500)
        # Attendre que la photo du produit soit vraiment affichée (sinon l'app montre le dessin du rayon)
        try:
            p.wait_for_function("""[...document.images].some((i) => i.src.includes('/images/products/') && i.complete && i.naturalWidth > 0)""", timeout=15000)
        except Exception:
            print("  photo non chargée :", k)
        # 2e ouverture : la photo est connue de l'app, elle s'affiche sans le dessin d'attente
        ev("window.__bayyin.pop()"); wait(900)
        ev(f"window.__bayyin.openProduct('{CODES[k]}')"); wait(3000)
        if k == "health":
            ev("window.__bayyin.sheetTab('health')"); wait(1200); snap(k); ev("window.__bayyin.sheetTab('halal')"); wait(500)
        else:
            snap(k)
            if k == "doubt": box("chain", "verdict-chain", 12)
            if k == "halal": box("hero", "verdict-hero", 0)
        ev("window.__bayyin.pop()"); wait(900)
    ev("window.__bayyin.setTab('additives')"); wait(1500); snap("additives")
    ev("window.__bayyin.setTab('settings')"); wait(800); ev("window.__bayyin.settingsPage('religion')"); wait(1200); snap("religion")
    ev("window.__bayyin.settingsPage(null)"); ev("window.__bayyin.setTab('scan')"); wait(600)
    ev("window.__bayyin.premium(true)"); wait(1200); ev("window.__bayyin.pop()"); wait(800)  # aperçu Premium : tous les rayons
    menu = ROOT / "mobile" / "scripts" / "fixtures"
    uri = "data:image/jpeg;base64," + base64.b64encode((menu / "menu-demo.jpg").read_bytes()).decode()
    ev("window.__bayyin.openTool('menu')"); wait(900)
    ev(f"window.__bayyinMenuPhoto && window.__bayyinMenuPhoto({json.dumps(uri)}, 1200, 1500, {(menu / 'menu-demo-lines.json').read_text()})"); wait(1500); snap("menu")
    ev("window.__bayyin.pop()"); wait(800)
    ev("window.__bayyin.openRankings()"); wait(1800); ev("window.__bayyinRankCat('spreads')"); wait(2500); snap("rank")
    ev("window.__bayyinRankCat(null)"); ev("window.__bayyin.pop()"); wait(700)
    ev("window.__bayyinPlacesAt = { lat: 48.8566, lon: 2.3522 }; window.__bayyin.openPlaces()"); wait(1500)
    ev("window.__bayyinPlacesLocate && window.__bayyinPlacesLocate()"); wait(7000); snap("places"); box("map", "places-map", 0)
    ev("window.__bayyinPlacesPick && window.__bayyinPlacesPick(2)"); wait(2000); snap("place"); box("place", "place-card", 0)
    ctx.close()
    if errs: print("  erreurs de page :", errs[:3])
    out = {k: "data:image/png;base64," + base64.b64encode(v).decode() for k, v in raw.items()}
    out["box"] = boxes
    return out

# ---------- 2. Textes ----------

T = {
  "fr": {
    "hero": ("Halal", "ou non ?", "Scannez. Bayyin répond,<br>et vous explique pourquoi.", ["Halal certifié", "Douteux", "Haram"]),
    "kinds": ["Aliments", "Cosmétiques", "Médicaments"],
    "premium": ("Premium", "Encore plus", "avec Premium", "7 jours d'essai gratuit avec l'abonnement annuel.",
                [("basket", "Mode courses"), ("aisle", "Mode rayon"), ("menu", "Carte du restaurant"), ("travel", "Mode voyage"), ("family", "Profils de la famille"), ("recipe", "Alerte recette")]),
    "alerts": ("Alertes", "Prévenu si un produit", "est rappelé", "Les rappels officiels des produits que vous avez scannés.",
               ("Produit rappelé", "Un produit de votre historique fait l'objet d'un rappel officiel. Touchez pour savoir quoi faire."),
               ("La recette a changé", "Un produit que vous achetez a changé de composition : son verdict est mis à jour."), "maintenant", "mardi 1 décembre"),
    "doubt": ("Explications", "Chaque doute", "est expliqué", "L'ingrédient en cause est nommé."),
    "health": ("Santé", "La note santé,", "sans jargon", "Nutrition, additifs, allergènes.", "Excellent"),
    "school": ("Votre avis", "Un verdict qui suit", "votre école", "Chaque point se règle un par un.", ["Avis courant", "Hanafite", "Malékite", "Chaféite", "Hanbalite"]),
    "rank": ("Classements", "Le meilleur du halal,", "rayon par rayon", "Plus de 30 rayons, sans rien scanner.", ["Biscuits", "Pizzas", "Shampoings"]),
    "additives": ("Additifs", "Tous les additifs", "décryptés", "Origine, statut halal, risque santé.", [("E120", "Carmin", "Insecte"), ("E441", "Gélatine", "Animale"), ("E100", "Curcumine", "Végétale")]),
    "places": ("À proximité", "Les commerces halal", "autour de vous", "Boucheries, restaurants, épiceries.", "Carte, horaires, itinéraire"),
    "privacy": ("Vie privée", "Sans compte.", "Sans publicité.", "Tout reste sur votre téléphone.",
                [("Aucune inscription", "Ouvrez l'app, scannez."), ("Aucun traceur", "Ni publicité, ni mesure d'audience."), ("Vos données chez vous", "Historique, profil et avis religieux restent sur l'appareil.")],
                ("Halal, santé, additifs.", "Tout en un scan.")),
  },
  "en": {
    "hero": ("Halal", "or not?", "Scan it. Bayyin answers,<br>and tells you why.", ["Certified halal", "Doubtful", "Haram"]),
    "kinds": ["Food", "Cosmetics", "Medicines"],
    "premium": ("Premium", "Even more", "with Premium", "7-day free trial with the yearly plan.",
                [("basket", "Shopping mode"), ("aisle", "Aisle mode"), ("menu", "Restaurant menu"), ("travel", "Travel mode"), ("family", "Family profiles"), ("recipe", "Recipe alert")]),
    "alerts": ("Alerts", "Alerted when a", "product is recalled", "Official recalls of the products you have scanned.",
               ("Product recalled", "A product in your history is subject to an official recall. Tap to see what to do."),
               ("The recipe has changed", "A product you buy has a new recipe: its verdict has been updated."), "now", ""),
    "doubt": ("Explained", "Every doubt", "is explained", "The ingredient at issue is named."),
    "health": ("Health", "A health score,", "no jargon", "Nutrition, additives, allergens.", "Excellent"),
    "school": ("Your view", "A verdict that follows", "your school", "Adjust each point, one by one.", ["Mainstream view", "Hanafi", "Maliki", "Shafi'i", "Hanbali"]),
    "rank": ("Rankings", "The best of halal,", "aisle by aisle", "Over 30 aisles, no scanning needed.", ["Biscuits", "Pizzas", "Shampoos"]),
    "additives": ("Additives", "Every additive", "decoded", "Origin, halal status, health risk.", [("E120", "Carmine", "Insect"), ("E441", "Gelatine", "Animal"), ("E100", "Curcumin", "Plant")]),
    "places": ("Nearby", "Halal shops", "around you", "Butchers, restaurants, grocers.", "Map, hours, directions"),
    "privacy": ("Privacy", "No account.", "No ads.", "Everything stays on your phone.",
                [("No sign-up", "Open the app, scan."), ("No trackers", "No ads, no audience measurement."), ("Your data stays with you", "History, profile and religious settings stay on the device.")],
                ("Halal, health, additives.", "All in one scan.")),
  },
  "tr": {
    "hero": ("Helal", "mi değil mi?", "Tarayın. Bayyin cevap verir<br>ve nedenini açıklar.", ["Helal sertifikalı", "Şüpheli", "Haram"]),
    "kinds": ["Gıda", "Kozmetik", "İlaç"],
    "premium": ("Premium", "Daha fazlası", "Premium ile", "Yıllık abonelikte 7 gün ücretsiz deneme.",
                [("basket", "Alışveriş modu"), ("aisle", "Raf modu"), ("menu", "Restoran menüsü"), ("travel", "Seyahat modu"), ("family", "Aile profilleri"), ("recipe", "Tarif uyarısı")]),
    "alerts": ("Uyarılar", "Geri çağırmalardan", "anında haberdar olun", "Taradığınız ürünlerin resmî geri çağırmaları.",
               ("Geri çağrılan ürün", "Geçmişinizdeki bir ürün resmî olarak geri çağrıldı. Ne yapmanız gerektiğini görmek için dokunun."),
               ("Tarif değişti", "Aldığınız bir ürünün içeriği değişti: hükmü güncellendi."), "şimdi", ""),
    "doubt": ("Açıklamalar", "Her şüphe", "açıklanır", "Sorunlu içerik adıyla belirtilir."),
    "health": ("Sağlık", "Sağlık puanı,", "jargonsuz", "Besin değeri, katkılar, alerjenler.", "Mükemmel"),
    "school": ("Görüşünüz", "Mezhebinize uyan", "bir hüküm", "Her konu tek tek ayarlanır.", ["Yaygın görüş", "Hanefi", "Maliki", "Şafii", "Hanbeli"]),
    "rank": ("Sıralamalar", "Helalin en iyisi,", "reyon reyon", "30'dan fazla reyon, taramadan.", ["Bisküviler", "Pizzalar", "Şampuanlar"]),
    "additives": ("Katkı maddeleri", "Tüm katkı maddeleri", "çözümlendi", "Köken, helal durumu, sağlık riski.", [("E120", "Karmin", "Böcek"), ("E441", "Jelatin", "Hayvansal"), ("E100", "Kurkumin", "Bitkisel")]),
    "places": ("Yakınınızda", "Helal işletmeler", "çevrenizde", "Kasaplar, restoranlar, marketler.", "Harita, saatler, yol tarifi"),
    "privacy": ("Gizlilik", "Hesap yok.", "Reklam yok.", "Her şey telefonunuzda kalır.",
                [("Kayıt yok", "Uygulamayı açın, tarayın."), ("Takip yok", "Reklam yok, ölçüm yok."), ("Verileriniz sizde", "Geçmiş, profil ve dini ayarlar cihazda kalır.")],
                ("Helal, sağlık, katkılar.", "Hepsi tek taramada.")),
  },
  "ar": {
    "hero": ("حلال", "أم لا؟", "امسح المنتج. بيّن يجيبك<br>ويشرح لك السبب.", ["حلال معتمد", "مشكوك فيه", "حرام"]),
    "kinds": ["أغذية", "مستحضرات تجميل", "أدوية"],
    "premium": ("بريميوم", "المزيد", "مع بريميوم", "تجربة مجانية لمدة 7 أيام مع الاشتراك السنوي.",
                [("basket", "وضع التسوق"), ("aisle", "وضع الرف"), ("menu", "قائمة المطعم"), ("travel", "وضع السفر"), ("family", "ملفات العائلة"), ("recipe", "تنبيه الوصفة")]),
    "alerts": ("التنبيهات", "تنبيه فوري", "عند سحب منتج", "عمليات السحب الرسمية للمنتجات التي مسحتها.",
               ("منتج مسحوب", "منتج من سجلك يخضع لسحب رسمي. اضغط لمعرفة ما يجب فعله."),
               ("تغيّرت الوصفة", "تغيّرت مكونات منتج تشتريه: تم تحديث حكمه."), "الآن", ""),
    "doubt": ("الشرح", "كل شكّ", "له تفسير", "يُذكر المكوّن المعني باسمه."),
    "health": ("الصحة", "تقييم صحي", "بلا تعقيد", "التغذية، المضافات، مسببات الحساسية.", "ممتاز"),
    "school": ("رأيك", "حكم يتبع", "مذهبك", "اضبط كل مسألة على حدة.", ["الرأي الشائع", "الحنفي", "المالكي", "الشافعي", "الحنبلي"]),
    "rank": ("التصنيفات", "أفضل الحلال", "قسمًا بقسم", "أكثر من 30 قسمًا، دون أي مسح.", ["بسكويت", "بيتزا", "شامبو"]),
    "additives": ("المضافات", "كل المضافات", "مشروحة", "المصدر، حكم الحلال، الخطر الصحي.", [("E120", "الكارمين", "حشري"), ("E441", "الجيلاتين", "حيواني"), ("E100", "الكركمين", "نباتي")]),
    "places": ("بالقرب منك", "المحلات الحلال", "من حولك", "ملاحم، مطاعم، بقالات.", "خريطة، مواعيد، اتجاهات"),
    "privacy": ("الخصوصية", "بلا حساب.", "بلا إعلانات.", "كل شيء يبقى على هاتفك.",
                [("بلا تسجيل", "افتح التطبيق وامسح."), ("بلا تتبّع", "لا إعلانات ولا قياس جمهور."), ("بياناتك عندك", "السجل والملف والإعدادات الدينية تبقى على الجهاز.")],
                ("حلال، صحة، مضافات.", "كل ذلك في مسح واحد.")),
  },
}

# ---------- 3. Mise en scène ----------
# Tout est dessiné sur une largeur de 430 px (iPhone 6,9" = 430 × 932 à densité 3) ;
# la hauteur suit le format (Android 1080 × 1920 → 430 × 764).

GREEN, GOLD, INK, MINT = "#14805A", "#F6C453", "#0F2A1E", "#E4F4EB"
W = 430

def font_css():
    css = (PUB / "fonts" / "fonts.css").read_text()
    css = re.sub(r"url\(\./([^)]+)\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((PUB / "fonts" / m.group(1)).read_bytes()).decode() + ")", css)
    for sub, rng in (("latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"),
                     ("latin-ext", "U+0100-02AF,U+0304,U+0308,U+0329,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF")):
        f = base64.b64encode((STORE / "fonts" / f"inter-{sub}-800-normal.woff2").read_bytes()).decode()
        css += f"@font-face{{font-family:'Inter Display';font-weight:800;src:url(data:font/woff2;base64,{f}) format('woff2');unicode-range:{rng}}}"
    return "<style>" + css + "</style>"

HEAD = "'Inter Display','IBM Plex Sans Arabic',sans-serif"
BODY = "'IBM Plex Sans','IBM Plex Sans Arabic',sans-serif"

def logo(n, uid):
    s = MASTER.replace("<svg ", f'<svg width="{n}" height="{n}" ', 1)
    return s.replace('id="', f'id="{uid}').replace("url(#", f"url(#{uid}")

def bg(kind):
    arcs = "rgb(255 255 255 / .07)" if kind != "light" else "rgb(20 128 90 / .10)"
    fill = {
        "green": "radial-gradient(130% 75% at 50% 0%, #1FA371 0%, #14805A 48%, #0B5A3F 100%)",
        "deep": "radial-gradient(120% 70% at 50% 100%, #1A9466 0%, #10704E 45%, #0A4A34 100%)",
        "light": "linear-gradient(180deg, #F4FBF7 0%, #E2F3EA 100%)",
    }[kind]
    return f'''<div style="position:absolute;inset:0;background:{fill}"></div>
      <svg style="position:absolute;inset:0" width="100%" height="100%" viewBox="0 0 430 932" preserveAspectRatio="xMidYMid slice">
        <circle cx="-60" cy="520" r="420" fill="none" stroke="{arcs}" stroke-width="1.5"/>
        <circle cx="520" cy="300" r="300" fill="none" stroke="{arcs}" stroke-width="1.5"/>
        <circle cx="215" cy="1180" r="520" fill="none" stroke="{arcs}" stroke-width="1.5"/></svg>'''

def heading(lang, eyebrow, a, b, sub, kind, top, size=50, align="center"):
    dark = kind != "light"
    ey = (f'<div style="display:inline-block;padding:7px 16px;border-radius:999px;font:700 13px/1 {BODY};letter-spacing:.16em;text-transform:uppercase;'
          f'background:{"rgb(255 255 255 / .14)" if dark else "#CDEBDB"};color:{"#fff" if dark else GREEN};margin-bottom:16px">{eyebrow}</div>') if eyebrow else ""
    acc = GOLD if dark else GREEN
    ink = "#fff" if dark else INK
    return f'''<div style="position:absolute;left:22px;right:22px;top:{top}px;text-align:{align}">{ey}
      <div data-fit style="font:800 {size}px/1.02 {HEAD};letter-spacing:{"-.045em" if lang != "ar" else "0"};color:{ink};white-space:nowrap">{a}<br><span style="color:{acc}">{b}</span></div>
      <div style="margin-top:14px;font:500 17.5px/1.35 {BODY};color:{"rgb(255 255 255 / .86)" if dark else "#3A5146"}">{sub}</div></div>'''

STATUS = '''<div style="position:absolute;left:0;right:0;top:0;height:46px;background:#fff;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:0 30px 0 34px;box-sizing:border-box;font:600 15px 'IBM Plex Sans',sans-serif;color:#000">
  <span>9:41</span>
  <svg width="68" height="13" viewBox="0 0 68 13"><g fill="#000"><rect x="0" y="8" width="3" height="5" rx="1"/><rect x="5" y="5.5" width="3" height="7.5" rx="1"/><rect x="10" y="3" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="13" rx="1"/>
  <path d="M31 3.2a9 9 0 0 1 12 0l-1.4 1.5a7 7 0 0 0-9.2 0zM33.4 5.8a5.5 5.5 0 0 1 7.2 0L39.2 7.3a3.5 3.5 0 0 0-4.4 0zM37 9.2l1.6 1.7L37 12.6l-1.6-1.7z"/>
  <rect x="47" y="1" width="19" height="11" rx="3" fill="none" stroke="#000" stroke-opacity=".4"/><rect x="49" y="3" width="15" height="7" rx="1.6"/></g></svg></div>'''

ANDROID_STATUS = '''<div style="position:absolute;left:0;right:0;top:0;height:40px;background:#fff;z-index:2;display:flex;align-items:center;justify-content:space-between;padding:0 22px 0 24px;box-sizing:border-box;font:500 14px 'IBM Plex Sans',sans-serif;color:#1B1B1B">
  <span>9:41</span>
  <svg width="58" height="14" viewBox="0 0 58 14"><g fill="#1B1B1B"><path d="M8 13L.6 4.2a11.6 11.6 0 0 1 14.8 0z"/><path d="M30 13V1L18 13z"/>
  <rect x="38" y="2" width="18" height="10" rx="2.5" fill="none" stroke="#1B1B1B" stroke-width="1.4"/><rect x="40" y="4" width="12" height="6" rx="1"/><rect x="56.4" y="5" width="1.6" height="4" rx=".8"/></g></svg></div>'''

DEVICE = {"os": "ios"}

def phone(img, w, x, y, rot=0, scroll=0, z=1, inner=None, status=True):
    """Téléphone : cadre, caméra, barre d'état, puis la vue de l'app (décalée de `scroll` px de l'app).
    iPhone (île dynamique) pour l'App Store, Android (caméra perforée, barre de gestes) pour Google Play."""
    if DEVICE["os"] == "android":
        pad, top = 7, 40
        k = (w - 2 * pad) / 390
        shot = inner if inner is not None else f'<img src="{img}" style="position:absolute;left:0;top:{top - scroll * k}px;width:100%;display:block">'
        return f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{w*2.13}px;transform:rotate({rot}deg);z-index:{z};
      border-radius:{w*0.105}px;background:linear-gradient(145deg,#3A3F3C,#151817);padding:{pad}px;box-sizing:border-box;
      box-shadow:0 0 0 1.5px rgb(255 255 255 / .1) inset,0 38px 70px -10px rgb(2 30 18 / .45),0 10px 24px rgb(2 30 18 / .25)">
      <div style="position:relative;width:100%;height:100%;border-radius:{w*0.085}px;overflow:hidden;background:#fff">
        {ANDROID_STATUS if status else ""}
        <div style="position:absolute;top:13px;left:50%;transform:translateX(-50%);width:14px;height:14px;border-radius:50%;background:#0A0A0A;box-shadow:0 0 0 2px #1d1d1d;z-index:3"></div>
        {shot}
        <div style="position:absolute;bottom:9px;left:50%;transform:translateX(-50%);width:{w*0.32}px;height:4.5px;border-radius:3px;background:rgb(0 0 0 / .55);z-index:3"></div></div></div>'''
    k = (w - 20) / 390
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{w*2.17}px;transform:rotate({rot}deg);z-index:{z};
      border-radius:{w*0.16}px;background:linear-gradient(145deg,#2B3530,#0B110E);padding:10px;box-sizing:border-box;
      box-shadow:0 0 0 1.5px rgb(255 255 255 / .08) inset,0 38px 70px -10px rgb(2 30 18 / .45),0 10px 24px rgb(2 30 18 / .25)">
      <div style="position:relative;width:100%;height:100%;border-radius:{w*0.135}px;overflow:hidden;background:#fff">
        {STATUS if status else ""}
        <div style="position:absolute;top:10px;left:50%;transform:translateX(-50%);width:{w*0.3}px;height:{w*0.085}px;border-radius:99px;background:#000;z-index:3"></div>
        {inner if inner is not None else f'<img src="{img}" style="position:absolute;left:0;top:{46 - scroll * k}px;width:100%;display:block">'}</div></div>'''

def crop(img, x1, y1, x2, y2, w, style=""):
    """Morceau de la vue de l'app (coordonnées en px de l'app, 390 de large), agrandi à la largeur w."""
    k = w / (x2 - x1)
    return f'''<div style="position:relative;width:{w}px;height:{(y2-y1)*k}px;overflow:hidden;{style}">
      <img src="{img}" style="position:absolute;left:{-x1*k}px;top:{-y1*k}px;width:{390*k}px;display:block"></div>'''

def card(inner, x, y, rot=0, pad=0, w=None, z=5, radius=22, extra=""):
    width = f"width:{w}px;" if w else ""
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;{width}transform:rotate({rot}deg);z-index:{z};background:#fff;border-radius:{radius}px;padding:{pad}px;overflow:hidden;
      box-shadow:0 24px 50px -12px rgb(2 30 18 / .35),0 6px 14px rgb(2 30 18 / .12);{extra}">{inner}</div>'''

def pill(text, color, icon, x, y, rot=0, size=21, z=6, dirn="ltr"):
    ic = {"ok": '<path d="M7 12.5l3.2 3.2L17 9" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
          "q": '<text x="12" y="17" text-anchor="middle" font-size="15" font-weight="800" font-family="Inter Display,sans-serif" fill="currentColor">?</text>',
          "x": '<path d="M8.5 8.5l7 7M15.5 8.5l-7 7" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'}[icon]
    return f'''<div dir="{dirn}" style="position:absolute;left:{x}px;top:{y}px;transform:rotate({rot}deg);z-index:{z};display:flex;align-items:center;gap:10px;padding:11px 20px 11px 12px;border-radius:999px;background:{color};
      color:#fff;font:800 {size}px/1 {HEAD};letter-spacing:-.02em;white-space:nowrap;box-shadow:0 18px 34px -10px rgb(2 30 18 / .45)">
      <span style="width:30px;height:30px;border-radius:50%;background:#fff;color:{color};display:flex;align-items:center;justify-content:center"><svg width="24" height="24" viewBox="0 0 24 24">{ic}</svg></span>{text}</div>'''

def page(lang, H, kind, body):
    return f'''<div dir="{"rtl" if lang == "ar" else "ltr"}" style="position:relative;width:{W}px;height:{H}px;overflow:hidden">{bg(kind)}{body}</div>'''

def ean13(code, w, h):
    """Code-barres EAN-13 exact (SVG)."""
    L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]
    G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"]
    R = ["".join("1" if c == "0" else "0" for c in x) for x in L]
    par = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"][int(code[0])]
    bits = "101" + "".join((L if par[i] == "L" else G)[int(d)] for i, d in enumerate(code[1:7])) + "01010" + "".join(R[int(d)] for d in code[7:13]) + "101"
    u = w / (len(bits) + 14)
    rects = "".join(f'<rect x="{(7 + i) * u:.2f}" y="0" width="{u + 0.05:.2f}" height="{h * (0.9 if i in (0, 2, 46, 48, 92, 94) else 0.8):.1f}"/>' for i, b in enumerate(bits) if b == "1")
    txt = f'<text x="{w/2}" y="{h*0.99}" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-size="{h*0.14:.1f}" letter-spacing="2">{code[0]} {code[1:7]} {code[7:]}</text>'
    return f'<svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" fill="#111">{rects}{txt}</svg>'

ICONS = {
    "food": '<path d="M5 9h14l-1.3 9.2a2 2 0 0 1-2 1.8H8.3a2 2 0 0 1-2-1.8zM9 9V7a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    "beauty": '<path d="M12 3c3 4.2 5.5 7.4 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 10.4 9 7.2 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
    "med": '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-35 12 12)" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.6 8.6l4.6 6.6" stroke="currentColor" stroke-width="2"/>',
}

def s_hero(lang, H, raw, t):
    a, b, sub, chips = t["hero"]
    kinds = t["kinds"]
    head = f'''<div style="position:absolute;top:34px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:10px;color:#fff;font:700 22px {BODY}" dir="ltr">
      <div style="width:38px;height:38px;border-radius:9px;overflow:hidden;box-shadow:0 0 0 1px rgb(255 255 255 / .3)">{logo(38, "h")}</div>Bayyin</div>'''
    and_ = DEVICE["os"] == "android"
    big = f'''<div style="position:absolute;left:16px;right:16px;top:84px;text-align:center;font:800 {(66 if and_ else 80) if lang != "ar" else (60 if and_ else 72)}px/0.98 {HEAD};letter-spacing:{"-.05em" if lang != "ar" else "0"};color:#fff">
      <div data-fit style="white-space:nowrap">{a}<br><span style="color:{GOLD}">{b}</span></div>
      <div style="margin-top:16px;font:500 18.5px/1.35 {BODY};letter-spacing:0;color:rgb(255 255 255 / .9)">{sub}</div>
      <div style="margin-top:16px;display:flex;justify-content:center;gap:8px;letter-spacing:0">{"".join(f'<span style="display:flex;align-items:center;gap:6px;padding:7px 12px 7px 9px;border-radius:999px;background:rgb(255 255 255 / .15);box-shadow:0 0 0 1px rgb(255 255 255 / .22) inset;font:700 14.5px/1 {BODY};color:#fff"><svg width="17" height="17" viewBox="0 0 24 24">{ICONS[k]}</svg>{n}</span>' for k, n in zip(("food", "beauty", "med"), kinds))}</div></div>'''
    # Écran du téléphone : la caméra vise un code-barres, le verdict monte du bas
    photo = "data:image/jpeg;base64," + base64.b64encode((STORE / "fixtures" / f"photo-{CODES['halal']}.jpg").read_bytes()).decode()
    pw = 310 if and_ else 340
    sw = pw - (14 if and_ else 20)
    fy, ly, vy = (50, 72, 232) if and_ else (70, 92, 296)  # cadre de scan, étiquette, verdict
    x1, y1, x2, y2 = raw["box"]["hero"]
    hero_h = (y2 - y1) * (sw - 24) / (x2 - x1)
    cam = f'''<div style="position:absolute;inset:0;background:#10241a url({photo}) center/cover;filter:blur(7px) brightness(.55) saturate(1.1);transform:scale(1.15)"></div>
      <div style="position:absolute;left:0;right:0;top:0;height:46px;display:flex;align-items:center;justify-content:space-between;padding:0 30px 0 34px;font:600 15px 'IBM Plex Sans',sans-serif;color:#fff;z-index:2"><span>9:41</span></div>
      <div style="position:absolute;left:{sw/2-118}px;top:{ly}px;width:236px;height:150px;border-radius:14px;background:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 10px 30px rgb(0 0 0 / .35)">{ean13(CODES["halal"], 200, 112)}</div>
      <div style="position:absolute;left:{sw/2-140}px;top:{fy}px;width:280px;height:194px">
        {"".join(f'<div style="position:absolute;{v}:0;{h_}:0;width:34px;height:34px;border-{v}:4px solid #fff;border-{h_}:4px solid #fff;border-{v}-{h_}-radius:14px"></div>' for v in ("top", "bottom") for h_ in ("left", "right"))}
        <div style="position:absolute;left:14px;right:14px;top:104px;height:3px;border-radius:2px;background:#5BF2AE;box-shadow:0 0 14px 4px rgb(91 242 174 / .7)"></div></div>
      <div style="position:absolute;left:12px;right:12px;top:{vy}px;border-radius:24px;overflow:hidden;box-shadow:0 -10px 40px rgb(0 0 0 / .35)">{crop(raw["halal"], x1, y1, x2, y2, sw - 24)}</div>
      <div style="position:absolute;left:0;right:0;top:{vy + hero_h + 14}px;bottom:0;background:#F3F6F4;border-radius:24px 24px 0 0"></div>'''
    py = 335 if and_ else 392
    return page(lang, H, "green", head + big + phone(None, pw, 45, py, -5, inner=cam, status=False) +
                pill(chips[1], "#E07B1F", "q", 268, py + 120, 8, 19) + pill(chips[2], "#D9423A", "x", 0, py + (200 if and_ else 262), -7, 19))

def s_doubt(lang, H, raw, t):
    ey, a, b, sub = t["doubt"]
    py = H * 0.29
    x1, y1, x2, y2 = raw["box"]["chain"]
    zh = (y2 - y1) * 392 / (x2 - x1)
    yc = py + 10 + 46 + (y1 + y2) / 2 * (350 - 20) / 390
    zoom = card(crop(raw["doubt"], x1, y1, x2, y2, 392), 19, min(yc - zh / 2, H - zh - 24), -2, 0, z=7)
    return page(lang, H, "light", heading(lang, ey, a, b, sub, "light", H * 0.05) + phone(raw["doubt"], 350, 40, py, 0) + zoom)

def ring(score, label, size=190):
    r, c = 62, 2 * 3.14159 * 62
    return f'''<div style="width:{size}px;height:{size}px;display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative">
      <svg width="150" height="150" viewBox="0 0 150 150" style="position:absolute;top:12px"><circle cx="75" cy="75" r="{r}" fill="none" stroke="#E3EFE8" stroke-width="13"/>
        <circle cx="75" cy="75" r="{r}" fill="none" stroke="#1A9A62" stroke-width="13" stroke-linecap="round" stroke-dasharray="{c*score/100:.1f} {c:.1f}" transform="rotate(-90 75 75)"/></svg>
      <div style="position:absolute;top:52px;width:100%;text-align:center;font:800 54px/1 {HEAD};letter-spacing:-.04em;color:{INK}" dir="ltr">{score}</div>
      <div style="position:absolute;bottom:8px;width:100%;text-align:center;font:800 25px/1 {HEAD};letter-spacing:-.02em;color:#178A57">{label}</div></div>'''

def s_health(lang, H, raw, t):
    ey, a, b, sub, label = t["health"]
    py = max(H * 0.29, 255)
    return page(lang, H, "deep", heading(lang, ey, a, b, sub, "deep", H * 0.05) + phone(raw["health"], 330, 22, py, -5) +
                card(ring(77, label), 226, py + 150, 7, 4))

def s_school(lang, H, raw, t):
    ey, a, b, sub, schools = t["school"]
    py = H * 0.31
    chips = ""
    for i, s in enumerate(schools):
        on = i == 0
        mark = ('<span style="width:26px;height:26px;border-radius:50%;background:#fff;color:#178A57;display:flex;align-items:center;justify-content:center"><svg width="20" height="20" viewBox="0 0 24 24"><path d="M6.5 12.5l3.5 3.5 7.5-7.5" stroke="currentColor" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>'
                if on else '<span style="width:22px;height:22px;border-radius:50%;border:2.5px solid #A9C7B7;box-sizing:border-box;margin:2px"></span>')
        chips += f'''<div style="position:absolute;{"right" if lang != "ar" else "left"}:{-8 if on else 8}px;top:{py + 70 + i * 74}px;transform:rotate({-2 if i % 2 else 1}deg);z-index:6;display:flex;align-items:center;gap:12px;
          padding:13px 22px 13px 14px;border-radius:20px;background:{"#178A57" if on else "#fff"};color:{"#fff" if on else "#185A3C"};font:800 22px/1 {HEAD};letter-spacing:-.02em;white-space:nowrap;
          box-shadow:0 18px 34px -12px rgb(2 30 18 / .35)">{mark}{s}</div>'''
    px = 18 if lang != "ar" else 112
    return page(lang, H, "light", heading(lang, ey, a, b, sub, "light", H * 0.05) + phone(raw["religion"], 300, px, py, 6 if lang != "ar" else -6) + chips)

def medal(n, x, y, color, size=74):
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{size}px;height:{size}px;border-radius:50%;z-index:6;display:flex;align-items:center;justify-content:center;
      background:radial-gradient(circle at 35% 30%, #fff8 0%, {color} 55%);border:4px solid #fff6;font:800 {size*0.5}px/1 {HEAD};color:#fff;box-shadow:0 14px 28px -8px rgb(0 0 0 / .4)">{n}</div>'''

def tag(text, x, y, rot, z=6):
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;transform:rotate({rot}deg);z-index:{z};padding:11px 20px;border-radius:16px;background:#fff;color:#185A3C;
      font:800 21px/1 {HEAD};letter-spacing:-.02em;white-space:nowrap;box-shadow:0 18px 34px -12px rgb(2 30 18 / .4)">{text}</div>'''

def s_rank(lang, H, raw, t):
    ey, a, b, sub, tags = t["rank"]
    py = H * 0.37
    return page(lang, H, "green", heading(lang, ey, a, b, sub, "green", H * 0.05) + phone(raw["rank"], 340, 45, py, 0) +
                medal(1, 6, H * 0.53, "#E3A920") + medal(2, 352, H * 0.63, "#A7B3BC", 66) + medal(3, 12, H * 0.76, "#C9793A", 60) +
                tag(tags[0], 8, H * 0.875, -6) + tag(tags[1], 300, H * 0.80, 7) + tag(tags[2], 290, H * 0.925, -4))

def s_additives(lang, H, raw, t):
    ey, a, b, sub, items = t["additives"]
    tone = [("#FBE4DE", "#C8402B"), ("#FDEBD3", "#C26A12"), ("#DDF2E5", "#178A57")]
    cards = ""
    for i, ((code, name, kind), (bgc, fg)) in enumerate(zip(items, tone)):
        inner = f'''<div style="display:flex;align-items:center;gap:14px;padding:16px 18px;white-space:nowrap">
          <span style="padding:8px 10px;border-radius:10px;background:{bgc};color:{fg};font:800 19px/1 {HEAD}" dir="ltr">{code}</span>
          <span style="flex:1;font:800 25px/1 {HEAD};letter-spacing:-.02em;color:{INK}">{name}</span>
          <span style="padding:8px 12px;border-radius:999px;background:{bgc};color:{fg};font:700 16px/1 {BODY}">{kind}</span></div>'''
        cards += card(inner, [18, 44, 26][i], H * 0.31 + i * 84, [-2, 2.5, -1.5][i], 0, 370)
    return page(lang, H, "light", phone(raw["additives"], 350, 40, H * 0.61 - 760, -3, scroll=60) + cards + heading(lang, ey, a, b, sub, "light", H * 0.65))

def s_places(lang, H, raw, t):
    ey, a, b, sub, chip = t["places"]
    m = f'''<div style="position:absolute;left:-30px;right:-30px;top:{H*0.33}px;perspective:900px;z-index:2">
      <div style="transform:rotateX(34deg) rotateZ(-6deg);transform-origin:50% 60%;border-radius:26px;overflow:hidden;box-shadow:0 40px 80px -20px rgb(0 0 0 / .5)">
        {crop(raw["places"], *raw["box"]["map"], 490)}</div></div>'''
    pin = f'''<div style="position:absolute;left:{W/2-34}px;top:{H*0.37}px;z-index:4;width:68px;height:86px">
      <svg width="68" height="86" viewBox="0 0 68 86"><path d="M34 84C34 84 6 50 6 31a28 28 0 0 1 56 0c0 19-28 53-28 53z" fill="{GREEN}" stroke="#fff" stroke-width="4"/><circle cx="34" cy="31" r="11" fill="#fff"/></svg></div>'''
    badge = f'''<div style="position:absolute;left:0;right:0;top:{H*0.625}px;display:flex;justify-content:center;z-index:5"><div style="padding:13px 22px;border-radius:999px;background:#178A57;color:#fff;
      font:800 20px/1 {HEAD};letter-spacing:-.02em;box-shadow:0 18px 34px -10px rgb(0 0 0 / .45);border:2px solid rgb(255 255 255 / .25)">{chip}</div></div>'''
    place = card(crop(raw["place"], *raw["box"]["place"], 360), 35, H * 0.72, -1.5, 0)
    return page(lang, H, "green", heading(lang, ey, a, b, sub, "green", H * 0.05) + m + pin + badge + place)

def s_privacy(lang, H, raw, t):
    ey, a, b, sub, items, (ta, tb) = t["privacy"]
    cards = ""
    gap = (H * 0.5) / 3
    for i, (h, d) in enumerate(items):
        inner = f'''<div style="display:flex;align-items:center;gap:16px;padding:20px 20px">
          <span style="flex:none;width:44px;height:44px;border-radius:50%;background:#178A57;display:flex;align-items:center;justify-content:center"><svg width="26" height="26" viewBox="0 0 24 24"><path d="M6.5 12.5l3.5 3.5 7.5-7.5" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
          <div><div style="font:800 24px/1.1 {HEAD};letter-spacing:-.02em;color:{INK}">{h}</div><div style="margin-top:5px;font:500 15.5px/1.35 {BODY};color:#4A5F55">{d}</div></div></div>'''
        cards += card(inner, [20, 32, 22][i], H * 0.33 + i * min(gap, 128), [-1.5, 1.5, -1][i], 0, 376)
    foot = f'''<div style="position:absolute;left:0;right:0;top:{H*0.82}px;text-align:center">
      <div dir="ltr" style="display:flex;justify-content:center;align-items:center;gap:12px;font:800 38px/1 {HEAD};letter-spacing:-.03em;color:#185A3C">
        <div style="width:62px;height:62px;border-radius:14px;overflow:hidden">{logo(62, "p")}</div>Bayyin</div>
      <div style="margin-top:14px;font:500 18px/1.3 {BODY};color:#3A5146">{ta} <span style="color:{GREEN};font-weight:700">{tb}</span></div></div>'''
    return page(lang, H, "light", heading(lang, ey, a, b, sub, "light", H * 0.05, 56) + cards + foot)

FEAT_ICONS = {
    "basket": '<path d="M4 6h2l2 10h10l2-7H7.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9.5" cy="19.5" r="1.5" fill="currentColor"/><circle cx="16.5" cy="19.5" r="1.5" fill="currentColor"/>',
    "aisle": '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M8 9v6M11 9v6M14 9v6M17 9v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    "menu": '<path d="M7 3v8a2 2 0 0 0 2 2v8M7 3v5M11 3v5a2 2 0 0 1-2 2M17 21V3c-2 1.5-3 4-3 7v3h3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    "travel": '<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" fill="none" stroke="currentColor" stroke-width="2"/>',
    "family": '<circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17" cy="9.5" r="2.3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M14.5 14.6c2.6-.4 4.9 1 5.5 4.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    "recipe": '<path d="M12 4a6 6 0 0 0-6 6v3.5L4.5 16h15L18 13.5V10a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
}

def s_premium(lang, H, raw, t):
    ey, a, b, sub, feats = t["premium"]
    py = max(H * 0.315, 282)
    tiles = ""
    for i, (k, name) in enumerate(feats):
        tiles += f'''<div style="position:absolute;{"right" if lang != "ar" else "left"}:{14 if i % 2 else 26}px;top:{py + 40 + i * 76}px;transform:rotate({-1.5 if i % 2 else 1.5}deg);z-index:6;
          display:flex;align-items:center;gap:11px;padding:11px 18px 11px 11px;border-radius:18px;background:#fff;white-space:nowrap;box-shadow:0 18px 34px -12px rgb(2 30 18 / .45)">
          <span style="width:38px;height:38px;border-radius:12px;background:{"#FCEFD0" if i == 2 else "#DDF2E5"};color:{"#B7791F" if i == 2 else "#178A57"};display:flex;align-items:center;justify-content:center"><svg width="24" height="24" viewBox="0 0 24 24">{FEAT_ICONS[k]}</svg></span>
          <span style="font:800 19.5px/1 {HEAD};letter-spacing:-.02em;color:{INK}">{name}</span></div>'''
    px = 10 if lang != "ar" else 110
    return page(lang, H, "deep", heading(lang, ey, a, b, sub, "deep", H * 0.05) + phone(raw["menu"], 310, px, py, -5 if lang != "ar" else 5) + tiles)

def notif(title, body, when, w=392):
    uid = "n" + str(abs(hash(title)) % 999)
    if DEVICE["os"] == "android":
        return f'''<div style="padding:14px 18px 16px;width:{w}px;box-sizing:border-box">
      <div style="display:flex;align-items:center;gap:8px;font:500 13.5px/1 {BODY};color:#5F6B65"><span style="width:22px;height:22px;border-radius:50%;overflow:hidden;display:block">{logo(22, uid)}</span>Bayyin · {when}</div>
      <div style="margin-top:9px;font:800 18.5px/1.15 {HEAD};letter-spacing:-.015em;color:{INK}">{title}</div>
      <div style="margin-top:4px;font:500 15px/1.35 {BODY};color:#3A5146">{body}</div></div>'''
    return f'''<div style="display:flex;gap:12px;align-items:flex-start;padding:14px 16px;width:{w}px;box-sizing:border-box">
      <div style="flex:none;width:42px;height:42px;border-radius:10px;overflow:hidden">{logo(42, uid)}</div>
      <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;font:600 13px/1 {BODY};color:#6B7C73;letter-spacing:.02em"><span>BAYYIN</span><span>{when}</span></div>
        <div style="margin-top:6px;font:800 18.5px/1.15 {HEAD};letter-spacing:-.015em;color:{INK}">{title}</div>
        <div style="margin-top:4px;font:500 15px/1.35 {BODY};color:#3A5146">{body}</div></div></div>'''

def s_alerts(lang, H, raw, t, premium=True):
    ey, a, b, sub, (rt, rb), (ct, cb), now, date = t["alerts"]
    py = H * 0.34
    lock = f'''<div style="position:absolute;inset:0;background:radial-gradient(120% 70% at 30% 10%, #2FBF83 0%, #14805A 45%, #0A4A34 100%)"></div>
      <div style="position:absolute;left:0;right:0;top:66px;text-align:center;color:#fff">        <div style="font:700 86px/1 'IBM Plex Sans',sans-serif;letter-spacing:-.02em;margin-top:6px">9:41</div></div>''' if DEVICE["os"] == "ios" else f'''<div style="position:absolute;inset:0;background:radial-gradient(120% 70% at 30% 10%, #2FBF83 0%, #14805A 45%, #0A4A34 100%)"></div>
      <div style="position:absolute;left:0;right:0;top:56px;text-align:center;color:#fff"><div style="font:400 92px/.95 'IBM Plex Sans',sans-serif;letter-spacing:-.01em">09<br>41</div></div>'''
    r = 22 if DEVICE["os"] == "ios" else 26
    top = py + (190 if DEVICE["os"] == "ios" else 240)
    cards = card(notif(rt, rb, now), 19, top, -1.5, 0, radius=r, extra="background:rgb(255 255 255 / .97)")
    if premium:
        cards += card(notif(ct, cb, "9:12"), 19, top + 140, 1.5, 0, radius=r, extra="background:rgb(255 255 255 / .97)")
    return page(lang, H, "light", heading(lang, ey, a, b, sub, "light", H * 0.05) + phone(None, 340, 45, py, 0, inner=lock, status=False) + cards)

SCENES = {
    "ios-6.9": [s_hero, s_doubt, s_health, s_school, s_premium, s_rank, s_additives, s_places, s_alerts, s_privacy],
    # Google Play : 8 captures au plus pour un téléphone
    "android": [s_hero, s_doubt, s_health, s_school, s_premium, s_additives, s_places, s_privacy],
}

def banner(lang, raw, t):
    a, b, sub, chips = t["hero"]
    kinds = t["kinds"]
    rtl = lang == "ar"
    side = "right" if not rtl else "left"
    other = "left" if not rtl else "right"
    pills_ = "".join(f'<span style="display:flex;align-items:center;gap:7px;padding:8px 14px 8px 10px;border-radius:999px;background:rgb(255 255 255 / .15);box-shadow:0 0 0 1px rgb(255 255 255 / .22) inset;font:700 17px/1 {BODY};color:#fff"><svg width="19" height="19" viewBox="0 0 24 24">{ICONS[k]}</svg>{n}</span>' for k, n in zip(("food", "beauty", "med"), kinds))
    return f'''<div dir="{"rtl" if rtl else "ltr"}" style="position:relative;width:1024px;height:500px;overflow:hidden">
      <div style="position:absolute;inset:0;background:radial-gradient(90% 120% at 30% 0%, #1FA371 0%, #14805A 50%, #0B5A3F 100%)"></div>
      <svg style="position:absolute;inset:0" width="1024" height="500"><circle cx="880" cy="250" r="330" fill="none" stroke="rgb(255 255 255 / .07)" stroke-width="2"/><circle cx="120" cy="620" r="360" fill="none" stroke="rgb(255 255 255 / .07)" stroke-width="2"/></svg>
      <div style="position:absolute;{other}:64px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center;color:#fff">
        <div dir="ltr" style="display:flex;align-items:center;gap:12px;font:700 26px {BODY};{"justify-content:flex-end;" if rtl else ""}"><div style="width:48px;height:48px;border-radius:11px;overflow:hidden;box-shadow:0 0 0 1px rgb(255 255 255 / .3)">{logo(48, "fb")}</div>Bayyin</div>
        <div data-fit style="margin-top:22px;font:800 84px/0.96 {HEAD};letter-spacing:{"-.05em" if not rtl else "0"};white-space:nowrap">{a} <span style="color:{GOLD}">{b}</span></div>
        <div style="margin-top:18px;font:500 22px/1.3 {BODY};color:rgb(255 255 255 / .9)">{sub.replace("<br>", " ")}</div>
        <div style="margin-top:22px;display:flex;gap:10px">{pills_}</div></div>
      <div style="position:absolute;{side}:40px;top:60px;width:300px;height:640px">{phone(raw["halal"], 270, 15, 0, -8 if not rtl else 8)}
        {pill(chips[0], "#16955F", "ok", -40 if not rtl else 150, 150, -7, 19)}{pill(chips[1], "#E07B1F", "q", 150 if not rtl else -40, 300, 6, 19)}</div></div>'''

def render(pg, html, H, out_w, out_h, path, fonts):
    pg.set_viewport_size({"width": W if out_w != 1024 else 1024, "height": round(H)})
    pg.set_content(f'<!doctype html><html><head><meta charset="utf-8">{fonts}<style>html,body{{margin:0;overflow:hidden}}</style></head><body>{html}</body></html>')
    pg.evaluate("document.fonts.ready.then(() => true)")
    # Titres : réduits jusqu'à tenir sur la largeur, une ligne par moitié de titre
    pg.evaluate("""document.querySelectorAll('[data-fit]').forEach((el) => {
      let f = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && f > 20) { f -= 1; el.style.fontSize = f + 'px'; }
    })""")
    pg.wait_for_timeout(250)
    im = Image.open(io.BytesIO(pg.screenshot(timeout=90000))).convert("RGB")
    if im.size != (out_w, out_h): im = im.resize((out_w, out_h), Image.LANCZOS)
    im.save(path, **({"quality": 88} if str(path).endswith(".jpg") else {}), optimize=True)

def main():
    dist = Path(sys.argv[1]).resolve()
    langs = sys.argv[2:] or ["fr", "en", "ar", "tr"]
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=str(dist)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    prods, fonts = products(), font_css()
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for lang in langs:
            raw = capture(b, srv.server_address[1], lang, prods)
            out = STORE / "screenshots" / lang
            out.mkdir(parents=True, exist_ok=True)
            for f in out.glob("*.jpg"): f.unlink()
            for tag_, (ow, oh, scale) in {"ios-6.9": (1290, 2796, 3), "android": (1080, 1920, 1080 / W)}.items():
                H = oh / scale
                DEVICE["os"] = "android" if tag_ == "android" else "ios"
                pg = b.new_page(device_scale_factor=scale)
                for i, scene in enumerate(SCENES[tag_]):
                    render(pg, scene(lang, H, raw, T[lang]), H, ow, oh, out / f"{i+1}-{tag_}.jpg", fonts)
                pg.close()
            # iPhone « écran moyen » (6,1"/6,3") : 1206 × 2622, réduit depuis le 6,9"
            for i in range(1, len(SCENES["ios-6.9"]) + 1):
                im = Image.open(out / f"{i}-ios-6.9.jpg")
                w = round(im.width * 2622 / im.height)
                im = im.resize((w, 2622), Image.LANCZOS)
                x = (w - 1206) // 2
                im.crop((x, 0, x + 1206, 2622)).save(out / f"{i}-ios-6.3.jpg", quality=88, optimize=True)
            DEVICE["os"] = "android"
            pg = b.new_page(device_scale_factor=2)
            render(pg, banner(lang, raw, T[lang]), 500, 1024, 500, STORE / f"play-feature-{lang}.png", fonts)
            pg.close()
            print("captures", lang, "ok")
        b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
