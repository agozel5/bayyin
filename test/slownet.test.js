import test from "node:test";
import assert from "node:assert/strict";
import { shareCalls, whenSlow } from "../mobile/src/slownet.js";

const wait = (n) => new Promise((r) => setTimeout(r, n));

test("la caméra puis la fiche : une seule requête par code", async () => {
  let n = 0;
  const call = shareCalls(async (k) => { n++; await wait(10); return k; });
  assert.deepEqual(await Promise.all([call("a"), call("a"), call("b")]), ["a", "a", "b"]);
  assert.equal(n, 2);
  await call("a");
  assert.equal(n, 3); // terminé : un nouvel appel repart
});

test("une erreur n'est pas gardée", async () => {
  let n = 0;
  const call = shareCalls(async () => { if (!n++) throw new Error("x"); return 1; });
  await assert.rejects(call("a"));
  assert.equal(await call("a"), 1);
});

test("réseau lent : la fiche gardée s'affiche, le réseau la remplace ensuite", async () => {
  const seen = [];
  const call = wait(60).then(() => "réseau");
  whenSlow(call, Date.now(), async () => "gardée", (p) => seen.push(p), { after: 15 });
  seen.push(await call);
  assert.deepEqual(seen, ["gardée", "réseau"]);
});

test("réseau rapide, ou rien de gardé : la fiche gardée n'est pas affichée", async () => {
  const seen = [];
  const fast = wait(5).then(() => 1);
  whenSlow(fast, Date.now(), async () => "gardée", (p) => seen.push(p), { after: 20 });
  const none = wait(40).then(() => 1);
  whenSlow(none, Date.now(), async () => null, (p) => seen.push(p), { after: 5 });
  await wait(60);
  assert.deepEqual(seen, []);
});

test("l'attente de la caméra compte : pas de second délai complet", async () => {
  const seen = [];
  whenSlow(wait(80), Date.now() - 5000, async () => "gardée", (p) => seen.push(p));
  await wait(20);
  assert.deepEqual(seen, ["gardée"]);
});
