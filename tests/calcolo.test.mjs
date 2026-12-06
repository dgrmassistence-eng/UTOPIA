import { test } from "node:test";
import assert from "node:assert/strict";
import { calcola, orarioNelGiorno, durata } from "../attese/calcolo.js";

const T = (hhmm) => new Date(`2027-03-10T${hhmm}:00`).getTime();

test("senza arrivo non conta niente", () => {
  assert.equal(calcola({}).importo, 0);
});

test("entro la franchigia di 90 minuti: niente", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("09:30") });
  assert.equal(r.attesaMin, 90);
  assert.equal(r.importo, 0);
});

test("un minuto oltre la franchigia vale un'ora intera", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("09:31") });
  assert.equal(r.oltreMin, 1);
  assert.equal(r.oreAttesa, 1);
  assert.equal(r.importo, 100);
});

test("esempio della specifica: 125 minuti, 35 oltre, 100 €", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("10:05") });
  assert.equal(r.attesaMin, 125);
  assert.equal(r.oltreMin, 35);
  assert.equal(r.importo, 100);
});

test("61 minuti oltre: due ore", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("10:31") });
  assert.equal(r.oreAttesa, 2);
  assert.equal(r.importo, 200);
});

test("i secondi non fanno scattare un'ora", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("09:30") + 59000 });
  assert.equal(r.importo, 0);
});

test("arrivo in anticipo: si conta dall'appuntamento", () => {
  const r = calcola({ arrivo: T("07:00"), appuntamento: T("08:00"), inizio: T("09:45") });
  assert.equal(r.daAppuntamento, true);
  assert.equal(r.attesaMin, 105);
  assert.equal(r.importo, 100);
});

test("arrivo in ritardo: si conta dall'arrivo", () => {
  const r = calcola({ arrivo: T("08:30"), appuntamento: T("08:00"), inizio: T("10:00") });
  assert.equal(r.daAppuntamento, false);
  assert.equal(r.attesaMin, 90);
  assert.equal(r.importo, 0);
});

test("attesa ancora aperta: usa l'ora attuale", () => {
  const r = calcola({ arrivo: T("08:00"), ora: T("11:00") });
  assert.equal(r.chiusa, false);
  assert.equal(r.oreAttesa, 2);
});

test("operazioni oltre i tempi pattuiti: senza franchigia", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("08:30"), fine: T("10:10"), pattuitiMin: 60 });
  assert.equal(r.importo, 100);
  assert.equal(r.oltreOperazioniMin, 40);
  assert.equal(r.oreOperazioni, 1);
});

test("attesa e operazioni si sommano", () => {
  const r = calcola({ arrivo: T("06:00"), inizio: T("08:00"), fine: T("10:30"), pattuitiMin: 60 });
  assert.equal(r.oreAttesa, 1);
  assert.equal(r.oreOperazioni, 2);
  assert.equal(r.importo, 300);
});

test("tariffa rivalutata", () => {
  const r = calcola({ arrivo: T("08:00"), inizio: T("10:00"), tariffa: 102.5 });
  assert.equal(r.importo, 102.5);
});

test("appuntamento dopo mezzanotte", () => {
  const rif = new Date("2027-03-10T23:30:00").getTime();
  const ap = orarioNelGiorno("00:30", rif);
  assert.equal(new Date(ap).getDate(), 11);
  assert.equal(orarioNelGiorno("", rif), undefined);
});

test("durata leggibile", () => {
  assert.equal(durata(125), "2 h 05 min");
  assert.equal(durata(35), "35 min");
});

import { unisciViaggi } from "../attese/calcolo.js";
test("unisciViaggi: aggiunge i nuovi, tiene il più completo, riempie il profilo", () => {
  const db = { viaggi: [{ id: "a", creato: 1, timbri: { arrivo: 1 }, catena: [1] }], profilo: { nome: "Io", targa: "" } };
  const r = unisciViaggi(db, { viaggi: [
    { id: "a", creato: 1, timbri: { arrivo: 1, fine: 2 }, catena: [1, 2] },
    { id: "b", creato: 5, timbri: { arrivo: 5 }, catena: [1] },
    { id: "x" }
  ], profilo: { nome: "Altro", targa: "AB123CD" } });
  assert.deepEqual(r, { nuovi: 1, aggiornati: 1 });
  assert.equal(db.viaggi[0].id, "b");
  assert.equal(db.viaggi[1].catena.length, 2);
  assert.deepEqual(db.profilo, { nome: "Io", targa: "AB123CD" });
  assert.deepEqual(unisciViaggi(db, { viaggi: db.viaggi }), { nuovi: 0, aggiornati: 0 });
});
