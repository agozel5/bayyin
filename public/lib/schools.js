// Position de chacune des quatre écoles sur les points où elles divergent, avec le livre et la page.
// Pages relevées dans l'Encyclopédie de fiqh du Koweït, Dorar, Dar al-Ifta et al-Dardir/al-Dusūqī (déc. 2026) : numéros selon l'édition citée.
// Affiché à tous depuis le 29 déc. 2026 (choix du propriétaire), avant relecture par une personne formée en fiqh : remettre à false pour tout cacher.
export const SCHOOL_VIEWS_LIVE = true;

export const FOUR_SCHOOLS = ["hanafi", "maliki", "shafii", "hanbali"];

// Livre -> [nom en lettres latines, nom arabe]
export const BOOKS = {
  badai: ["Badā'iʿ al-Ṣanā'iʿ", "بدائع الصنائع"], abidin: ["Ibn ʿĀbidīn", "حاشية ابن عابدين"], hidaya: ["al-Hidāya", "الهداية"],
  tabyin: ["Tabyīn al-Ḥaqā'iq", "تبيين الحقائق"], khaniyya: ["al-Fatāwā al-Khāniyya", "الفتاوى الخانية"],
  mudawwana: ["al-Mudawwana", "المدونة"], muntaqa: ["al-Muntaqā", "المنتقى"], bidaya: ["Bidāyat al-Mujtahid", "بداية المجتهد"],
  kharshi: ["al-Kharshī", "شرح الخرشي"], dusuqi: ["al-Dusūqī", "حاشية الدسوقي"],
  majmu: ["al-Majmūʿ", "المجموع"], minhaj: ["Minhāj al-Ṭālibīn", "منهاج الطالبين"], mughnim: ["Mughnī al-Muḥtāj", "مغني المحتاج"], nihaya: ["Nihāyat al-Muḥtāj", "نهاية المحتاج"],
  insaf: ["al-Inṣāf", "الإنصاف"], kashshaf: ["Kashshāf al-Qināʿ", "كشاف القناع"], iqna: ["al-Iqnāʿ", "الإقناع"], mughni: ["al-Mughnī", "المغني"],
  muslim: ["Ṣaḥīḥ Muslim", "صحيح مسلم"], jaziri: ["al-Jazīrī", "الجزيري"], dar: ["Dar al-Ifta", "دار الإفتاء المصرية"],
};

const kuwait = (p, id) => ({ src: "kuwait", p, url: `https://shamela.ws/book/11430/${id}` });
const dar = (n, id) => ({ src: "dar", p: n, url: `https://www.dar-alifta.org/ar/fatwa/details/${id}` });
// [décision, références, précision] ; décision : permis, deconseille, douteux (l'école est partagée), interdit
const SEA = { maliki: ["permis", [["mudawwana", "1/452"]]], shafii: ["permis", [["majmu", "9/32"]]], hanbali: ["permis", [["insaf", "10/274"]]] };

// Signalement -> positions
export const SCHOOL_VIEWS = {
  vinaigre_vin: { compare: kuwait("5/27-28", 2677), hanafi: ["permis", [["badai", "5/114"], ["abidin", "1/290"]]], maliki: ["permis", [["muntaqa", "3/153"], ["bidaya", "1/461"]], "retenu"],
    shafii: ["interdit", [["mughnim", "1/82"], ["minhaj", "15"]]], hanbali: ["interdit", [["kashshaf", "1/187"], ["insaf", "1/230"]]] },
  crevettes: { compare: dar("432", 14033), hanafi: ["permis", [["badai", "5/36"], ["dar", "432"]], "debat"], ...SEA },
  fruits_de_mer: { compare: dar("8088", 19764), hanafi: ["interdit", [["badai", "5/35-36"], ["hidaya", "4/353"]]], ...SEA },
  grenouille: { compare: { src: "dorar", p: "", url: "https://dorar.net/feqhia/3544" }, hanafi: ["interdit", [["hidaya", "4/69"], ["tabyin", "5/296"]]], maliki: ["permis", [["dusuqi", "2/115"]]],
    shafii: ["interdit", [["majmu", "9/32"], ["mughnim", "4/298"]]], hanbali: ["interdit", [["insaf", "10/274"], ["kashshaf", "6/193"]]] },
  escargot: { compare: { src: "islamqa", p: "114855", url: "https://islamqa.info/ar/answers/114855" }, hanafi: ["interdit", [["majmu", "9/16"]], "rapporte"], maliki: ["permis", [["mudawwana", "1/542"], ["muntaqa", "3/110"]], "rituel"],
    shafii: ["interdit", [["majmu", "9/16"]]], hanbali: ["interdit", [["majmu", "9/16"]], "rapporte"] },
  insectes_alimentaires: { compare: kuwait("5/144", 2908), hanafi: ["interdit", [["khaniyya", "3/358"]]], maliki: ["permis", [["kharshi", "1/81"], ["dusuqi", "2/115"]], "rituel"],
    shafii: ["interdit", [["mughnim", "4/303"], ["minhaj", "322"]]], hanbali: ["interdit", [["kashshaf", "6/191"], ["iqna", "4/309"]]] },
  cheval: { compare: kuwait("5/138", 2897), hanafi: ["deconseille", [["jaziri", "2/6"]]], maliki: ["interdit", [["dusuqi", "2/117"], ["jaziri", "2/6"]], "debat"],
    shafii: ["permis", [["muslim", "1941"]]], hanbali: ["permis", [["muslim", "1941"]]] },
  presure: { compare: kuwait("5/155", 2931), about: "presure", hanafi: ["douteux", [["badai", "5/43"]], "debat"], maliki: ["interdit", [["kharshi", "1/85"]]],
    shafii: ["interdit", [["nihaya", "1/227"]]], hanbali: ["interdit", [["mughni", "11/89"]]] },
};

// Sujets qui ont leur propre phrase courte (schools.short.<id>) ; les autres : « Les écoles ne sont pas d'accord sur cet ingrédient. »
export const SHORT_TEXT = ["vinaigre_vin", "presure", "insectes_alimentaires", "cheval", "crevettes"];
export const sameEverywhere = (v) => FOUR_SCHOOLS.every((s) => v[s][0] === v.hanafi[0]);

const arabic = (lang) => lang === "ar" || lang === "ur";
export const refText = (refs, lang) => refs.map(([b, p]) => `${BOOKS[b][arabic(lang) ? 1 : 0]} ${p}`).join(arabic(lang) ? "، " : " ; ");
