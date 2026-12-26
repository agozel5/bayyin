// Outils communs aux bases de médicaments et de rappels
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { "User-Agent": "Bayyin/1.0 (+https://bayyinapp.com)" };

export async function readJson(url, tries = 5) {
  for (let i = 1; ; i++) {
    try {
      const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i >= tries) throw new Error(`${e.message} (${url})`);
      await sleep(2000 * i * i);
    }
  }
}

// Clé de contrôle GS1 (UPC-A, EAN-13, GTIN-14)
export function checkDigit(body) {
  let sum = 0;
  [...String(body)].reverse().forEach((c, i) => { sum += Number(c) * (i % 2 ? 1 : 3); });
  return (10 - (sum % 10)) % 10;
}
export const ean13 = (twelve) => twelve + checkDigit(twelve);
export const validGtin = (g) => /^\d{12,14}$/.test(g) && !/^0+$/.test(g) && checkDigit(g.slice(0, -1)) === Number(g.slice(-1));

/** Codes-barres écrits dans un texte libre (« UPC 0 12345-67890 5 ») : clé de contrôle vérifiée. */
export function gtinsIn(text) {
  const out = new Set();
  const s = String(text || "");
  if (!/\b(upc|gtin|ean|bar ?codes?)\b/i.test(s)) return [];
  for (const m of s.matchAll(/(?<![\d/])\d(?:[ .-]{0,2}\d)*/g)) {
    const groups = m[0].split(/[ .-]+/);
    // Plus longue suite de groupes entiers qui forme un code valide
    for (let i = 0; i < groups.length; i++) {
      let g = "", best = 0;
      for (let j = i; j < groups.length && g.length + groups[j].length <= 14; j++) {
        g += groups[j];
        if (validGtin(g)) { best = j + 1; }
      }
      if (best) { out.add(groups.slice(i, best).join("")); i = best - 1; }
    }
  }
  return [...out];
}
