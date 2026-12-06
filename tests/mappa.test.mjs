import { test } from "node:test";
import assert from "node:assert/strict";
import { FonteAPezzi, leggiTile, nomePezzo } from "../server/mappa/src/fonte.js";
import { leggiPunti, cerchio, limiti } from "../mappa/punti.js";

/** Un R2 finto: i pezzi stanno in memoria e get legge un intervallo come il binding vero. */
function r2Finto(pezzi, nome) {
  return {
    async get(chiave, { range } = {}) {
      const i = pezzi.findIndex((_, n) => nomePezzo(nome, n) === chiave);
      if (i < 0) return null;
      const b = pezzi[i].slice(range.offset, range.offset + range.length);
      return { arrayBuffer: async () => b.buffer };
    },
  };
}
const archivio = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7 + 3) % 256);
const PEZZO = 64;
const pezzi = [];
for (let o = 0; o < archivio.length; o += PEZZO) pezzi.push(archivio.slice(o, o + PEZZO));

test("mappa: i pezzi si leggono come un file unico, anche a cavallo tra due pezzi", async () => {
  const f = new FonteAPezzi(r2Finto(pezzi, "italia"), "italia", PEZZO, archivio.length);
  for (const [o, n] of [[0, 10], [60, 10], [64, 64], [5, 300], [990, 10], [0, 1000]]) {
    const { data } = await f.getBytes(o, n);
    assert.deepEqual(new Uint8Array(data), archivio.slice(o, o + n), `${o}+${n}`);
  }
});

test("mappa: oltre la fine dell'archivio restituisce solo i byte che ci sono", async () => {
  const f = new FonteAPezzi(r2Finto(pezzi, "italia"), "italia", PEZZO, archivio.length);
  const { data } = await f.getBytes(980, 16384);
  assert.deepEqual(new Uint8Array(data), archivio.slice(980));
});

test("mappa: un pezzo mancante è un errore, non dati sbagliati", async () => {
  const f = new FonteAPezzi(r2Finto(pezzi.slice(0, 3), "italia"), "italia", PEZZO, archivio.length);
  await assert.rejects(() => f.getBytes(150, 100), /pezzo 3 mancante/);
});

test("mappa: nomi dei pezzi e indirizzi delle tile", () => {
  assert.equal(nomePezzo("italia", 7), "italia.pmtiles.007");
  assert.deepEqual(leggiTile("/italia/12/2180/1468.mvt", "italia"), { z: 12, x: 2180, y: 1468 });
  assert.equal(leggiTile("/italia/16/1/1.mvt", "italia"), null);
  assert.equal(leggiTile("/italia/2/4/0.mvt", "italia"), null);
  assert.equal(leggiTile("/europa/1/0/0.mvt", "italia"), null);
  assert.equal(leggiTile("/italia/1/0/0.png", "italia"), null);
  assert.equal(leggiTile("/italia/../../segreti", "italia"), null);
});

test("mappa: dall'indirizzo solo punti validi, al massimo 20", () => {
  const q = "?p=45.46,9.19,15,Arrivato&p=999,9,1,Sbagliato&p=45.47,9.2,abc,Senza%20precisione&p=x&p=,,1,Vuoto";
  assert.deepEqual(leggiPunti(q), [{ lat: 45.46, lon: 9.19, acc: 15, nome: "Arrivato" }, { lat: 45.47, lon: 9.2, acc: 0, nome: "Senza precisione" }]);
  assert.equal(leggiPunti("?" + Array.from({ length: 30 }, () => "p=45,9,1,A").join("&")).length, 20);
});

test("mappa: cerchio di precisione e riquadro dei punti", () => {
  const c = cerchio(45, 9, 100, 4);
  assert.equal(c.length, 5);
  assert.deepEqual(c[0], c[4]);
  assert.ok(Math.abs((c[1][1] - 45) * 111195 - 100) < 1, "a nord il cerchio è a 100 m dal centro");
  assert.deepEqual(limiti([{ lat: 45, lon: 9 }, { lat: 46, lon: 8 }]), [[8, 45], [9, 46]]);
});

import { IMPORTANTI, RUMORE, tipoLuogo, filtroAltri, iconaImportante } from "../mappa/luoghi.js";

test("mappa: luoghi importanti per chi guida con icona e nome, gli altri da toccare", () => {
  for (const k of ["fuel", "parking", "toilets", "hospital", "pharmacy", "police", "station"]) assert.ok(k in IMPORTANTI, k);
  for (const k of ["restaurant", "clothes", "cafe", "clinic"]) assert.ok(!(k in IMPORTANTI) && !RUMORE.includes(k), k);
  for (const k of ["tree", "bench", "bus_stop", "subway_entrance"]) assert.ok(RUMORE.includes(k), k);
  assert.equal(tipoLuogo("restaurant"), "ristorante");
  assert.equal(tipoLuogo("artwork"), "opera d'arte");
  assert.equal(tipoLuogo("fuel"), "distributore di carburante");
  assert.equal(tipoLuogo("tipo_sconosciuto"), "");
  assert.equal(tipoLuogo("constructor"), "");
  for (const k of Object.keys(IMPORTANTI)) assert.ok(tipoLuogo(k), `nome italiano per ${k}`);
  const giorno = iconaImportante("luoghi:"), notte = iconaImportante("");
  assert.deepEqual(giorno.slice(0, 4), ["match", ["get", "kind"], "fuel", "luogo-carburante"]);
  assert.equal(giorno[giorno.indexOf("toilets") + 1], "luoghi:toilets");
  assert.equal(notte[notte.indexOf("toilets") + 1], "toilets");
  assert.equal(giorno.length, 2 + Object.keys(IMPORTANTI).length * 2 + 1);
  assert.ok(JSON.stringify(filtroAltri).includes('["has","name"]'));
});
