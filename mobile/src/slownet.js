// Réseau lent (sous-sol d'un supermarché) : règles seules, sans interface (testées dans test/slownet.test.js).

/** Au-delà de ce délai depuis le début de l'appel, la fiche gardée sur le téléphone s'affiche */
export const SLOW_AFTER = 1000;

/** Partage l'appel en cours pour une même clé : deux demandes simultanées, une seule requête */
export function shareCalls(fn, now = Date.now) {
  const open = new Map();
  const call = (key) => {
    const cur = open.get(key);
    if (cur) return cur.p;
    const p = Promise.resolve().then(() => fn(key)).finally(() => open.delete(key));
    open.set(key, { p, at: now() });
    return p;
  };
  call.startedAt = (key) => (open.get(key) || { at: now() }).at;
  return call;
}

/** Si `call` n'a pas répondu à temps, lit la version gardée et la donne à `onCached` (jamais après la réponse) */
export function whenSlow(call, startedAt, read, onCached, { after = SLOW_AFTER, now = Date.now } = {}) {
  let done = false;
  const timer = setTimeout(async () => {
    const kept = await Promise.resolve().then(read).catch(() => null);
    if (kept && !done) onCached(kept);
  }, Math.max(0, after - (now() - startedAt)));
  const stop = () => { done = true; clearTimeout(timer); };
  call.then(stop, stop);
}
