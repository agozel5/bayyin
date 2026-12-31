// Page d'un produit partagé (p.html?p=code) : le verdict, l'ingrédient en cause et les alternatives, sans l'app.
// Mêmes règles que l'app, avec l'avis courant : le lien ne dit jamais quelle école suit la personne qui partage.
import { createClient } from "./lib/off.js";
import { readLabel } from "./lib/highlight.js";
import { SCHOOL_VIEWS, SCHOOL_VIEWS_LIVE } from "./lib/schools.js";
import { TEXTS } from "./p-texts.js";

const IOS = "https://apps.apple.com/app/id6828549276", ANDROID = "https://play.google.com/store/apps/details?id=io.github.agozel5.bayyin";
const COLOR = { haram: "#D2453A", mashbouh: "#B25E00", halal: "#14805A", inconnu: "#55665C" };
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

const wanted = (navigator.languages || [navigator.language || "fr"]).map((l) => String(l).slice(0, 2).toLowerCase());
const lang = wanted.find((l) => TEXTS[l]) || "fr";
const T = TEXTS[lang];
document.documentElement.lang = lang;
document.documentElement.dir = lang === "ar" || lang === "ur" ? "rtl" : "ltr";
const dict = (l) => import(`./lib/i18n/${l}.js`).then((m) => m.default);
let D = {}, EN = {};
const t = (k) => D[k] || EN[k] || "";

const code = new URLSearchParams(location.search).get("p") || "";
const ua = navigator.userAgent;
$("cta").href = /iPhone|iPad|iPod/.test(ua) ? IOS : /Android/.test(ua) ? ANDROID : "./#get";
$("ctaT").textContent = T.cta;
$("fine").textContent = T.fine;
$("have").textContent = T.have;
$("have").href = "bayyin://p/" + code;
$("retry").textContent = T.retry;
$("retry").onclick = () => location.reload();
$("h").textContent = T.loading;

const kindOf = (s) => (s === "haram" || s === "mashbouh" ? s : s === "inconnu" ? "inconnu" : "halal");
const flagName = (f) => (f.group === "gras" ? `${f.code} ${t("flag.fatty.label")}` : [f.code, t(`flag.${f.id}.label`) || f.label].filter(Boolean).join(" "));
const nameOf = (p) => (p.names && p.names[lang]) || p.name || p.names?.any || T.product;

// sub : ce que cache un code (« E471 » : dérivé d'acides gras)
function hit(text, sub) {
  const s = text.trim().replace(/\s+/g, " ");
  const p = el("p", "hit" + (s.length > 48 ? " l" : s.length > 20 ? " m" : ""), s);
  if (sub && sub.toLowerCase() !== s.toLowerCase()) p.append(el("small", "", sub));
  return p;
}

// La liste, coupée autour du mot en cause : quelques ingrédients avant, quelques-uns après
function paint(box, parts, main, max) {
  const chunk = (list, room, fromEnd) => {
    const out = [];
    for (const x of fromEnd ? [...list].reverse() : list) {
      if (room <= 0) { out.push({ t: "text", text: "… " }); break; }
      let s = x.text;
      if (s.length > room && x.t !== "hl") s = fromEnd ? "… " + s.slice(-room).replace(/^\S*\s/, "") : s.slice(0, room).replace(/\s\S*$/, "") + " …";
      out.push({ ...x, text: s });
      room -= x.text.length;
      if (s !== x.text) break;
    }
    return fromEnd ? out.reverse() : out;
  };
  const para = (list) => {
    const p = el("p");
    p.dir = "auto"; // liste souvent en français ou en anglais, même quand la page est en arabe
    for (const x of list) {
      if (x.t === "text") p.append(x.text);
      else {
        const warn = x.t === "hl" && (x.kind === "haram" || x.kind === "mashbouh");
        const s = el(x.t === "allergen" ? "b" : "span", warn ? "also" : "", x.text);
        if (warn) s.style.setProperty("--c", COLOR[x.kind]);
        p.append(s);
      }
    }
    return p;
  };
  if (main < 0) { box.append(para(chunk(parts, max, false))); return; }
  const before = chunk(parts.slice(0, main), max * 0.45, true), after = chunk(parts.slice(main + 1), max * 0.5, false);
  // la virgule qui suit le mot en cause ne commence pas la ligne d'après
  if (after[0]) after[0] = { ...after[0], text: after[0].text.replace(/^[\s,;.:)\]]+/, "") };
  const last = before[before.length - 1];
  if (last) before[before.length - 1] = { ...last, text: last.text.replace(/[\s([]+$/, "") };
  if (before.some((x) => x.text.trim())) box.append(para(before));
  const f = (parts[main].flags || []).find((x) => x.severity === parts[main].kind);
  box.append(hit(parts[main].text, f && f.code ? t(f.group === "gras" ? "flag.fatty.label" : `flag.${f.id}.label`) : ""));
  const end = after[after.length - 1];
  if (end) end.text = end.text.replace(/[\s,;:(]+$/, "");
  if (after.some((x) => x.text.trim())) box.append(para(after));
}

function show(p) {
  document.body.classList.remove("wait");
  const v = p.verdict, k = kindOf(v.status), box = $("list");
  document.documentElement.style.setProperty("--v", COLOR[k]);
  document.title = `${nameOf(p)} : ${t(`status.${v.status}.label`)}`;
  $("h").textContent = T["h_" + k];
  const plain = (x) => x.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");
  $("name").textContent = [nameOf(p), p.brand].filter((x, i, a) => x && (!i || !plain(a[0]).includes(plain(x)))).join(", ");
  $("name").dir = "auto";
  box.textContent = "";
  const serious = v.flags.filter((f) => !f.covered && f.severity === (k === "haram" ? "haram" : "mashbouh"));
  const parts = k === "inconnu" ? [] : readLabel(String(p.ingredients || "").replace(/^[\s.,;:]+/, ""), { flags: v.flags.filter((f) => !f.covered), risks: [] });
  if (k === "inconnu") box.append(el("p", "", T.nolist));
  else if (k === "halal") { if (parts.length) paint(box, parts, -1, 330); else box.append(el("p", "", t(`status.${v.status}.lead`))); }
  else {
    const main = parts.findIndex((x) => x.t === "hl" && x.kind === k);
    if (main < 0 && serious[0]) { box.append(hit(flagName(serious[0]))); if (parts.length) paint(box, parts, -1, 200); }
    else paint(box, parts, main, 260);
  }
  $("stamp").textContent = t(`status.${v.status}.label`);
  $("stamp").hidden = false;
  const differ = SCHOOL_VIEWS_LIVE && v.flags.some((f) => SCHOOL_VIEWS[f.id] && !f.covered);
  $("say").textContent = differ ? T.schools : k === "mashbouh" ? t("status.mashbouh.lead") : T["say_" + k];
  const src = p.kind === "medicine" ? null : p.offUrl;
  $("note").append(T.note + " ");
  if (src) { const a = el("a", "", p.kind === "beauty" ? "Open Beauty Facts" : "Open Food Facts"); a.href = src; a.rel = "noopener"; $("note").append(a); }
}

function problem(title, text, retry) {
  document.body.classList.remove("wait");
  $("h").textContent = title;
  $("label").hidden = true;
  $("say").textContent = text;
  $("retry").hidden = !retry;
}

async function alternatives(client, p) {
  if (p.kind === "medicine" || !(p.categories || []).length) return;
  const list = (await client.alternatives(p)).slice(0, 3);
  if (!list.length) return;
  $("altT").textContent = kindOf(p.verdict.status) === "halal" ? T.better : T.alts;
  for (const a of list) {
    const li = el("li"), link = el("a"), mid = el("div");
    link.href = "p.html?p=" + encodeURIComponent(a.code);
    if (a.image && /^https:\/\/images\.open(food|beauty)facts\.org\//.test(a.image)) {
      const img = el("img"); img.src = a.image; img.alt = ""; img.loading = "lazy"; img.width = img.height = 58;
      img.onerror = () => img.replaceWith(el("span", "no")); link.append(img);
    } else link.append(el("span", "no"));
    mid.append(el("b", "", nameOf(a)), el("small", "", [t(`status.${a.verdict.status}.label`), a.brand].filter(Boolean).join(", ")));
    link.append(mid);
    const s = a.health && a.health.score && a.health.score.score;
    if (s !== undefined && s !== null) { const e = el("em", "", String(s)); e.append(el("small", "", t("detail.health"))); link.append(e); }
    li.append(link); $("altL").append(li);
  }
  $("alts").hidden = false;
}

(async () => {
  if (!/^\d{6,14}$/.test(code)) { location.replace("./"); return; }
  const client = createClient({ medBase: new URL("data/med/", location.href).href });
  const words = Promise.all([dict(lang), lang === "en" ? {} : dict("en")]);
  let p;
  try { p = await client.product(code); } catch { problem(T.net_t, T.net_p, true); return; }
  try { [D, EN] = await words; } catch { problem(T.net_t, T.net_p, true); return; }
  if (!p) { problem(T.none_t, T.none_p, false); return; }
  show(p);
  alternatives(client, p).catch(() => {}); // facultatif : sans réponse, la page reste complète
})();
