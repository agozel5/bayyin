// Site de présentation : textes selon la langue du navigateur, démonstration de scan,
// lien « Ouvrir dans l'app » si l'adresse porte un produit (?p=code).
const D = {
  en: {
    get: "Download", title: "Halal, health, additives. One scan is enough.",
    lead: "Scan a food, cosmetic or medicine. Bayyin reads the ingredients for you and tells you if it is halal according to your school, how good it is for your health and which additives it contains.",
    ios_s: "Download on the", android_s: "Get it on", fine: "Free, no ads, no account needed.", open: "Open this product in the app",
    p0: "Gummy sweets", p1: "Filled biscuits", p2: "Plain yogurt", p3: "Shower gel", demo_note: "Illustrative examples.",
    how_t: "Three steps", s1t: "Scan the barcode", s1p: "Or search the product by name. It even works in the aisle, without holding your phone straight.",
    s2t: "Read the verdict", s2p: "Halal, doubtful or haram according to your school, with the ingredient or additive involved explained.",
    s3t: "Choose better", s3p: "Health score out of 100, Nutri-Score, additives to avoid and healthier alternatives in the same aisle.",
    feat_t: "Everything the label says, made clear",
    f1t: "Your school, your verdict", f1p: "Hanafi, Maliki, Shafi'i, Hanbali or majority view: rules differ for seafood and some additives, and Bayyin follows yours.",
    f2t: "Over 500 additives explained", f2p: "Animal or plant origin, known risks, what science says: each E-number explained in one sentence.",
    f3t: "Food, cosmetics, medicines", f3p: "Toothpaste, shampoo, capsules: gelatine, alcohol and animal-derived ingredients are spotted everywhere.",
    f4t: "Recall alerts", f4p: "If a product you scanned is recalled in France, Bayyin lets you know.",
    f5t: "Halal shops near you", f5p: "Butchers, restaurants and grocers on a map, with directions and opening hours.",
    f6t: "Your privacy first", f6p: "No ads, no mandatory account. Your history stays on your phone.",
    ev_t: "Halal not your concern?", ev_p: "Turn off the halal verdict in one tap and Bayyin becomes a health scanner: Nutri-Score, additives, allergens and, nearby, organic shops and vegetarian restaurants.", ev_toggle: "Halal verdict",
    faq_t: "Frequently asked questions",
    q1: "Is Bayyin really free?", a1: "Yes. Scanning, the halal verdict, the health score and additives are free and ad-free. An optional Premium subscription adds tools such as aisle mode and the comparison tool.",
    q2: "How does Bayyin decide a product is halal?", a2: "Bayyin reads the ingredient list and additives, spots those of animal or alcoholic origin, and applies your school's rules. It also shows halal labels found on the product. It is a decision aid, not a religious ruling: when in doubt, rely on a certifier's label and a scholar's advice.",
    q3: "Where does the data come from?", a3: "From the open databases Open Food Facts and Open Beauty Facts, the French public medicines database and RappelConso for recalls. If a product is missing, you can photograph its ingredients to analyse them.",
    q4: "Which languages?", a4: "French, English, Arabic, Turkish, German, Spanish, Dutch, Italian, Urdu, Indonesian, Malay and Bengali.",
    fin_t: "Next product, you'll know.", privacy: "Privacy", terms: "Terms", legal: "Legal notice", contact: "Contact",
    picks: "Example products", links: "Links",
  },
  ar: {
    get: "تحميل", title: "حلال، صحة، إضافات. مسح واحد يكفي.",
    lead: "امسح غذاءً أو مستحضر تجميل أو دواءً. يقرأ بيّن المكوّنات بدلاً منك ويخبرك إن كان حلالاً حسب مذهبك، وما قيمته لصحتك، وما الإضافات التي يحتويها.",
    ios_s: "حمّله من", android_s: "متوفر على", fine: "مجاني، بلا إعلانات، بلا حساب إلزامي.", open: "افتح هذا المنتج في التطبيق",
    p0: "حلوى جيلاتينية", p1: "بسكويت محشو", p2: "زبادي طبيعي", p3: "جل استحمام", demo_note: "أمثلة توضيحية.",
    how_t: "ثلاث خطوات", s1t: "امسح الباركود", s1p: "أو ابحث عن المنتج باسمه. يعمل حتى في الرف دون إمساك الهاتف بشكل مستقيم.",
    s2t: "اقرأ الحكم", s2p: "حلال أو مشبوه أو حرام حسب مذهبك، مع شرح المكوّن أو الإضافة المعنية.",
    s3t: "اختر الأفضل", s3p: "تقييم صحي من 100، و Nutri-Score، والإضافات التي يجب تجنبها، وبدائل أفضل في الرف نفسه.",
    feat_t: "كل ما تقوله الملصقة، بوضوح",
    f1t: "مذهبك، حكمك", f1p: "حنفي أو مالكي أو شافعي أو حنبلي أو رأي الجمهور: تختلف الأحكام في المأكولات البحرية وبعض الإضافات، وبيّن يتبع مذهبك.",
    f2t: "أكثر من 500 إضافة مشروحة", f2p: "مصدر حيواني أو نباتي، المخاطر المعروفة، ما يقوله العلم: كل رمز E مشروح بجملة واحدة.",
    f3t: "أغذية ومستحضرات وأدوية", f3p: "معجون أسنان، شامبو، كبسولات: الجيلاتين والكحول والمكوّنات الحيوانية تُكتشف في كل مكان.",
    f4t: "تنبيهات سحب المنتجات", f4p: "إذا سُحب منتج مسحته في فرنسا، ينبّهك بيّن.",
    f5t: "متاجر حلال بالقرب منك", f5p: "ملاحم ومطاعم وبقالات على الخريطة، مع الاتجاهات وساعات العمل.",
    f6t: "خصوصيتك أولاً", f6p: "بلا إعلانات ولا حساب إلزامي. سجلك يبقى على هاتفك.",
    ev_t: "لا يعنيك الحلال؟", ev_p: "أوقف حكم الحلال بلمسة واحدة ليصبح بيّن ماسحاً صحياً: Nutri-Score والإضافات ومسببات الحساسية، ومتاجر عضوية ومطاعم نباتية بالقرب منك.", ev_toggle: "حكم الحلال",
    faq_t: "أسئلة شائعة",
    q1: "هل بيّن مجاني حقاً؟", a1: "نعم. المسح وحكم الحلال والتقييم الصحي والإضافات مجانية وبلا إعلانات. اشتراك Premium اختياري يضيف أدوات مثل وضع الرف والمقارنة.",
    q2: "كيف يقرر بيّن أن المنتج حلال؟", a2: "يقرأ بيّن قائمة المكوّنات والإضافات، ويرصد ما كان مصدره حيوانياً أو كحولياً، ويطبّق أحكام مذهبك. ويعرض أيضاً شعارات الحلال الموجودة على المنتج. إنه أداة مساعدة وليس فتوى: عند الشك اعتمد على شعار جهة معتمدة ورأي عالم.",
    q3: "من أين تأتي البيانات؟", a3: "من قواعد البيانات المفتوحة Open Food Facts و Open Beauty Facts، وقاعدة الأدوية العامة الفرنسية، و RappelConso لسحب المنتجات. وإذا كان المنتج غير موجود، يمكنك تصوير مكوّناته لتحليلها.",
    q4: "بأي لغات؟", a4: "الفرنسية والإنجليزية والعربية والتركية والألمانية والإسبانية والهولندية والإيطالية والأردية والإندونيسية والملايوية والبنغالية.",
    fin_t: "المنتج القادم، ستعرف.", privacy: "الخصوصية", terms: "الشروط", legal: "إشعار قانوني", contact: "اتصل بنا",
    picks: "أمثلة منتجات", links: "روابط",
  },
  tr: {
    get: "İndir", title: "Helal, sağlık, katkı maddeleri. Tek tarama yeter.",
    lead: "Bir gıdayı, kozmetiği veya ilacı tarayın. Bayyin içindekileri sizin yerinize okur; mezhebinize göre helal olup olmadığını, sağlığınız için ne kadar iyi olduğunu ve hangi katkı maddelerini içerdiğini söyler.",
    ios_s: "İndirin", android_s: "Şurada", fine: "Ücretsiz, reklamsız, hesap gerekmez.", open: "Bu ürünü uygulamada aç",
    p0: "Jelibon", p1: "Dolgulu bisküvi", p2: "Sade yoğurt", p3: "Duş jeli", demo_note: "Örnekler bilgilendirme amaçlıdır.",
    how_t: "Üç adımda", s1t: "Barkodu tarayın", s1p: "Ya da ürünü adıyla arayın. Telefonu düz tutmadan, rafta bile çalışır.",
    s2t: "Kararı okuyun", s2p: "Mezhebinize göre helal, şüpheli ya da haram; ilgili içerik veya katkı maddesi açıklanır.",
    s3t: "Daha iyisini seçin", s3p: "100 üzerinden sağlık puanı, Nutri-Score, kaçınılacak katkılar ve aynı rafta daha sağlıklı alternatifler.",
    feat_t: "Etiketin söylediği her şey, açıkça",
    f1t: "Mezhebiniz, kararınız", f1p: "Hanefi, Maliki, Şafii, Hanbeli veya cumhur görüşü: deniz ürünleri ve bazı katkılarda hükümler değişir, Bayyin sizinkini izler.",
    f2t: "500'den fazla katkı maddesi açıklanır", f2p: "Hayvansal mı bitkisel mi, bilinen riskler, bilimin söyledikleri: her E kodu tek cümleyle.",
    f3t: "Gıda, kozmetik, ilaç", f3p: "Diş macunu, şampuan, kapsül: jelatin, alkol ve hayvansal içerikler her yerde tespit edilir.",
    f4t: "Geri çağırma uyarıları", f4p: "Taradığınız bir ürün Fransa'da geri çağrılırsa Bayyin sizi uyarır.",
    f5t: "Yakınınızdaki helal işletmeler", f5p: "Kasaplar, restoranlar ve marketler haritada; yol tarifi ve çalışma saatleriyle.",
    f6t: "Önce gizliliğiniz", f6p: "Reklam yok, zorunlu hesap yok. Geçmişiniz telefonunuzda kalır.",
    ev_t: "Helal sizin için önemli değil mi?", ev_p: "Helal kararını tek dokunuşla kapatın, Bayyin bir sağlık tarayıcısına dönüşsün: Nutri-Score, katkı maddeleri, alerjenler ve yakınınızdaki organik mağazalar ile vejetaryen restoranlar.", ev_toggle: "Helal kararı",
    faq_t: "Sık sorulan sorular",
    q1: "Bayyin gerçekten ücretsiz mi?", a1: "Evet. Tarama, helal kararı, sağlık puanı ve katkı maddeleri ücretsiz ve reklamsızdır. İsteğe bağlı Premium abonelik raf modu ve karşılaştırma gibi araçlar ekler.",
    q2: "Bayyin bir ürünün helal olduğuna nasıl karar verir?", a2: "Bayyin içindekiler listesini ve katkı maddelerini okur, hayvansal veya alkollü kaynaklı olanları tespit eder ve mezhebinizin hükümlerini uygular. Üründeki helal logolarını da gösterir. Bu bir karar yardımcısıdır, fetva değildir: şüphede bir kuruluşun logosuna ve bir âlimin görüşüne başvurun.",
    q3: "Veriler nereden geliyor?", a3: "Açık veri tabanları Open Food Facts ve Open Beauty Facts, Fransız kamu ilaç veri tabanı ve geri çağırmalar için RappelConso'dan. Ürün yoksa içindekileri fotoğraflayıp analiz edebilirsiniz.",
    q4: "Hangi dillerde?", a4: "Fransızca, İngilizce, Arapça, Türkçe, Almanca, İspanyolca, Felemenkçe, İtalyanca, Urduca, Endonezyaca, Malayca ve Bengalce.",
    fin_t: "Bir sonraki üründe, bileceksiniz.", privacy: "Gizlilik", terms: "Koşullar", legal: "Yasal bilgiler", contact: "İletişim",
    picks: "Örnek ürünler", links: "Bağlantılar",
  },
};

// Démonstration : quatre produits types (pas de marque), verdict et note santé
const DEMO = {
  fr: [["Haram", "Gélatine de porc", 34, "Santé : mauvaise"], ["Halal probable", "Aucun ingrédient en cause", 38, "Santé : médiocre"], ["Halal", "Lait, ferments", 86, "Santé : excellente"], ["Douteux", "Alcool dans le parfum", 62, "Ingrédients : bon"]],
  en: [["Haram", "Pork gelatine", 34, "Health: poor"], ["Likely halal", "No ingredient of concern", 38, "Health: mediocre"], ["Halal", "Milk, cultures", 86, "Health: excellent"], ["Doubtful", "Alcohol in the fragrance", 62, "Ingredients: good"]],
  ar: [["حرام", "جيلاتين الخنزير", 34, "الصحة: سيئة"], ["حلال على الأرجح", "لا مكوّن مقلق", 38, "الصحة: متوسطة"], ["حلال", "حليب، خمائر", 86, "الصحة: ممتازة"], ["مشبوه", "كحول في العطر", 62, "المكوّنات: جيدة"]],
  tr: [["Haram", "Domuz jelatini", 34, "Sağlık: kötü"], ["Muhtemelen helal", "Sorunlu içerik yok", 38, "Sağlık: vasat"], ["Helal", "Süt, mayalar", 86, "Sağlık: mükemmel"], ["Şüpheli", "Parfümde alkol", 62, "İçerik: iyi"]],
};
const COLORS = ["#D2453A", "#1E9E66", "#1E9E66", "#D8921F"];

const lang = (navigator.language || "fr").slice(0, 2).toLowerCase();
const dict = D[lang];
if (dict) {
  document.documentElement.lang = lang;
  if (lang === "ar") document.documentElement.dir = "rtl";
  document.querySelectorAll("[data-i]").forEach((el) => { const v = dict[el.dataset.i]; if (v) el.textContent = v; });
  document.querySelectorAll("[data-i-aria]").forEach((el) => { const v = dict[el.dataset.iAria]; if (v) el.setAttribute("aria-label", v); });
  if (dict.title) document.title = "Bayyin — " + dict.title;
}

const demo = DEMO[lang] || DEMO.fr;
const phone = document.querySelector(".phone");
const card = document.getElementById("verdict");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let cur = 0, timer = null, touched = false;
function show(i) {
  cur = i;
  const [label, why, score, health] = demo[i];
  document.querySelectorAll(".picks button").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.p === i)));
  const apply = () => {
    card.style.setProperty("--v", COLORS[i]);
    document.getElementById("vLabel").textContent = label;
    document.getElementById("vWhy").textContent = why;
    document.getElementById("vRing").textContent = score;
    document.getElementById("vHealth").textContent = health;
  };
  if (reduce) return apply();
  phone.classList.add("scan");
  setTimeout(() => { apply(); phone.classList.remove("scan"); }, 650);
}
document.querySelectorAll(".picks button").forEach((b) => b.addEventListener("click", () => { touched = true; clearInterval(timer); show(+b.dataset.p); }));
show(0);
// Défile seul tant que la personne n'a rien touché (sauf si elle préfère moins d'animations)
if (!reduce) timer = setInterval(() => { if (!touched && !document.hidden) show((cur + 1) % demo.length); }, 3600);

// Interrupteur « verdict halal » de la section mode santé : bascule quand on arrive dessus
const tg = document.querySelector(".toggle");
if (tg) {
  tg.classList.add("on");
  if ("IntersectionObserver" in window && !reduce) {
    new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) setTimeout(() => tg.classList.remove("on"), 500); }), { threshold: 0.8 }).observe(tg);
  } else tg.classList.remove("on");
}

const p = new URLSearchParams(location.search).get("p");
if (p && /^\d{6,14}$/.test(p)) {
  document.getElementById("openLink").href = "bayyin://p/" + p;
  document.getElementById("open").hidden = false;
}
