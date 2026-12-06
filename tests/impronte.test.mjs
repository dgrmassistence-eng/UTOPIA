import { test } from "node:test";
import assert from "node:assert/strict";
import { aggiungi, verifica, contenuto, sha256 } from "../attese/impronte.js";

// Il formato delle impronte usato fino al 6 dicembre 2026: i viaggi registrati allora devono restare integri.
const contenutoDiPrima = (e) => JSON.stringify([e.tipo, e.evento, e.t, e.lat ?? null, e.lon ?? null, e.acc ?? null, e.motivo ?? null]);
async function catenaDiPrima(eventi) {
  const v = { catena: [] };
  let prec = "UTOPIA";
  for (const e of eventi) { const x = { ...e, h: await sha256(prec + "|" + contenutoDiPrima(e)) }; v.catena.push(x); prec = x.h; }
  return v;
}

test("SHA-256 standard: chiunque può ricalcolare le impronte", async () => {
  assert.equal(await sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("i viaggi registrati prima restano integri", async () => {
  const v = await catenaDiPrima([
    { tipo: "timbro", evento: "arr", t: 1796545000000, lat: 45.4642, lon: 9.19, acc: 12 },
    { tipo: "timbro", evento: "ini", t: 1796551000000 },
    { tipo: "correzione", evento: "ini", t: 1796550000000, motivo: "Timbro dimenticato" }
  ]);
  assert.equal(await verifica(v), true);
});

test("senza campi nuovi il contenuto è identico a prima", () => {
  const e = { tipo: "timbro", evento: "arr", t: 1, lat: 45, lon: 9, acc: 5 };
  assert.equal(contenuto(e), contenutoDiPrima(e));
});

test("una correzione porta ora e luogo in cui è stata scritta, e non si possono ritoccare", async () => {
  const v = { catena: [] };
  await aggiungi(v, { tipo: "timbro", evento: "arr", t: 1796545000000, lat: 45.4642, lon: 9.19, acc: 12 });
  await aggiungi(v, { tipo: "correzione", evento: "arr", t: 1796544000000, motivo: "Timbro dimenticato", fatto: 1796560000000, lat: 45.47, lon: 9.2, acc: 20 });
  assert.equal(await verifica(v), true);
  v.catena[1].fatto -= 3600000;
  assert.equal(await verifica(v), false, "anticipare l'ora della correzione rompe la catena");
  v.catena[1].fatto += 3600000;
  assert.equal(await verifica(v), true);
  v.catena[0].lat = 45.5;
  assert.equal(await verifica(v), false, "spostare il punto di un timbro rompe la catena");
});
