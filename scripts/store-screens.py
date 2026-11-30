"""Captures App Store et Google Play : 8 écrans mis en scène à partir de la vraie app (version native, rendue en web).

Usage :
    cd mobile && npx expo export -p web --output-dir dist-web && cd ..
    python3 scripts/store-screens.py mobile/dist-web            # fr, en, ar, tr
    python3 scripts/store-screens.py mobile/dist-web fr en      # seulement ces langues
Sortie : docs/store/screenshots/<langue>/N-ios-6.9.jpg (1290 × 2796) et N-android.jpg (1080 × 1920).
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
        ev(f"window.__bayyin.openProduct('{CODES[k]}')"); wait(3000)
        if k == "health":
            ev("window.__bayyin.sheetTab('health')"); wait(1200); snap(k); ev("window.__bayyin.sheetTab('halal')"); wait(500)
        else:
            snap(k)
            if k == "doubt": box("chain", "verdict-chain", 12)
        ev("window.__bayyin.pop()"); wait(900)
    ev("window.__bayyin.setTab('additives')"); wait(1500); snap("additives")
    ev("window.__bayyin.setTab('settings')"); wait(800); ev("window.__bayyin.settingsPage('religion')"); wait(1200); snap("religion")
    ev("window.__bayyin.settingsPage(null)"); ev("window.__bayyin.setTab('scan')"); wait(600)
    ev("window.__bayyin.premium(true)"); wait(1200); ev("window.__bayyin.pop()"); wait(800)  # aperçu Premium : tous les rayons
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

def phone(img, w, x, y, rot=0, scroll=0, z=1):
    """Téléphone : cadre, île dynamique, barre d'état, puis la vue de l'app (décalée de `scroll` px de l'app)."""
    k = (w - 20) / 390
    return f'''<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{w*2.17}px;transform:rotate({rot}deg);z-index:{z};
      border-radius:{w*0.16}px;background:linear-gradient(145deg,#2B3530,#0B110E);padding:10px;box-sizing:border-box;
      box-shadow:0 0 0 1.5px rgb(255 255 255 / .08) inset,0 38px 70px -10px rgb(2 30 18 / .45),0 10px 24px rgb(2 30 18 / .25)">
      <div style="position:relative;width:100%;height:100%;border-radius:{w*0.135}px;overflow:hidden;background:#fff">
        {STATUS}
        <div style="position:absolute;top:10px;left:50%;transform:translateX(-50%);width:{w*0.3}px;height:{w*0.085}px;border-radius:99px;background:#000;z-index:3"></div>
        <img src="{img}" style="position:absolute;left:0;top:{46 - scroll * k}px;width:100%;display:block"></div></div>'''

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

def s_hero(lang, H, raw, t):
    a, b, sub, chips = t["hero"]
    head = f'''<div style="position:absolute;top:{H*0.045}px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:10px;color:#fff;font:700 22px {BODY}" dir="ltr">
      <div style="width:38px;height:38px;border-radius:9px;overflow:hidden;box-shadow:0 0 0 1px rgb(255 255 255 / .3)">{logo(38, "h")}</div>Bayyin</div>'''
    big = f'''<div style="position:absolute;left:16px;right:16px;top:{H*0.1}px;text-align:center;font:800 {84 if lang != "ar" else 76}px/0.98 {HEAD};letter-spacing:{"-.05em" if lang != "ar" else "0"};color:#fff">
      <div data-fit style="white-space:nowrap">{a}<br><span style="color:{GOLD}">{b}</span></div>
      <div style="margin-top:18px;font:500 19px/1.35 {BODY};letter-spacing:0;color:rgb(255 255 255 / .88)">{sub}</div></div>'''
    py = H * 0.43
    return page(lang, H, "green", head + big + phone(raw["halal"], 330, 52, py, -7) +
                pill(chips[1], "#E07B1F", "q", 238, py + 18, 9) + pill(chips[0], "#16955F", "ok", 4, py + 170, -7) +
                pill(chips[2], "#D9423A", "x", 22, py + H * 0.4, -5, 19))

def s_doubt(lang, H, raw, t):
    ey, a, b, sub = t["doubt"]
    py = H * 0.29
    zoom = card(crop(raw["doubt"], *raw["box"]["chain"], 392), 19, py + H * 0.43, -2, 0)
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
    return page(lang, H, "deep", phone(raw["health"], 340, 24, H * 0.62 - 738, -6, scroll=180) +
                card(ring(77, label), 222, H * 0.28, 7, 4) + heading(lang, ey, a, b, sub, "deep", H * 0.66))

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

SCENES = [s_hero, s_doubt, s_health, s_school, s_rank, s_additives, s_places, s_privacy]

def render(pg, html, H, out_w, out_h, path, fonts):
    pg.set_viewport_size({"width": W, "height": round(H)})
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
    im.save(path, quality=88, optimize=True)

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
                pg = b.new_page(device_scale_factor=scale)
                for i, scene in enumerate(SCENES):
                    render(pg, scene(lang, H, raw, T[lang]), H, ow, oh, out / f"{i+1}-{tag_}.jpg", fonts)
                pg.close()
            print("captures", lang, "ok")
        b.close()
    srv.shutdown()

if __name__ == "__main__":
    main()
