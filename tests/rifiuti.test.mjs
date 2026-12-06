import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  SUGGERIMENTI, cercaEER, voceSpecchio, normalizzaCodice, capitolo, pasqua, festivi, piuGiorniLavorativi, scadenzaAnnotazione,
  giorniTra, piuMesi, prossimoNumero, giacenze, carichiAperti, scadenzaDeposito, obblighi, campiRegistro, esportaCSV
} from "../rifiuti/norme.js";
import { voci as leggiVoci, righe, applicaBatterie } from "../strumenti/aggiorna-eer.mjs";

const { voci } = JSON.parse(await readFile(new URL("../rifiuti/eer.json", import.meta.url), "utf8"));
const codice = (c) => voci.find((v) => v[0] === c);

test("elenco EER: completo, senza doppioni, con le batterie della Decisione (UE) 2025/934", () => {
  const sei = voci.filter((v) => v[0].length === 8);
  assert.ok(sei.length > 850, `codici: ${sei.length}`);
  assert.equal(new Set(voci.map((v) => v[0])).size, voci.length);
  assert.deepEqual(codice("15 01 01"), ["15 01 01", "imballaggi di carta e cartone", false]);
  assert.equal(codice("13 02 05")[2], true);
  assert.equal(codice("16 06 07")[1], "rifiuti di batterie al litio");
  assert.equal(codice("16 06 07")[2], true);
  assert.equal(codice("16 06 04")[2], true, "le alcaline diventano pericolose");
  assert.equal(codice("19 02 11"), undefined, "voce soppressa");
  assert.equal(codice("16 06 05"), undefined, "vecchia voce sostituita");
  for (const v of sei) assert.ok(v[1].length > 3 && !/^\*/.test(v[1]), v[0]);
});

test("ogni suggerimento a parole punta a codici esistenti", () => {
  for (const s of SUGGERIMENTI) for (const c of s.codici) assert.ok(codice(c), `${c} (${s.parole})`);
});

test("ricerca a parole: «stracci sporchi d'olio» porta a 15 02 02*", () => {
  const r = cercaEER(voci, "stracci sporchi d'olio");
  assert.equal(r[0].codice, "15 02 02");
  assert.equal(r[0].pericoloso, true);
  assert.equal(r[0].stato, "S");
  assert.ok(r.some((x) => x.codice === "15 02 03"), "propone anche la voce non pericolosa");
});

test("ricerca a parole: esempi comuni", () => {
  assert.equal(cercaEER(voci, "olio motore usato")[0].codice, "13 02 05");
  assert.equal(cercaEER(voci, "cartone")[0].codice, "15 01 01");
  assert.equal(cercaEER(voci, "pallet")[0].codice, "15 01 03");
  assert.equal(cercaEER(voci, "cartongesso")[0].codice, "17 08 02");
  assert.equal(cercaEER(voci, "batteria auto")[0].codice, "16 06 01");
  assert.equal(cercaEER(voci, "Toner")[0].codice, "08 03 18");
  assert.ok(cercaEER(voci, "segatura").some((x) => x.codice.startsWith("03 01")));
});

test("ricerca per codice, con o senza spazi e asterisco", () => {
  assert.equal(cercaEER(voci, "150202")[0].codice, "15 02 02");
  assert.equal(cercaEER(voci, "15.02.02*")[0].codice, "15 02 02");
  assert.ok(cercaEER(voci, "17 05").every((x) => x.codice.startsWith("17 05")));
  assert.deepEqual(cercaEER(voci, ""), []);
});

test("ricerca nel testo ufficiale per parole che non sono nei suggerimenti", () => {
  const r = cercaEER(voci, "fanghi galvanici");
  assert.ok(r.length > 0);
});

test("codici a specchio", () => {
  assert.equal(voceSpecchio(voci, "15 02 03"), "15 02 02");
  assert.equal(voceSpecchio(voci, "15 02 02"), "15 02 03");
  assert.equal(voceSpecchio(voci, "08 01 11"), "08 01 12");
  assert.equal(voceSpecchio(voci, "17 05 04"), "17 05 03");
  assert.equal(voceSpecchio(voci, "15 01 01"), null);
  assert.equal(voceSpecchio(voci, "99 99 99"), null);
});

test("normalizzazione e capitolo del codice", () => {
  assert.equal(normalizzaCodice("150101"), "15 01 01");
  assert.equal(normalizzaCodice(" 15-01-01 * "), "15 01 01");
  assert.equal(normalizzaCodice("1501"), "");
  const [cap, sotto] = capitolo(voci, "15 01 01");
  assert.match(cap, /IMBALLAGGI/);
  assert.match(sotto, /imballaggi/);
});

test("Pasqua e festività nazionali", () => {
  assert.equal(pasqua(2026).toDateString(), new Date(2026, 3, 5).toDateString());
  assert.equal(pasqua(2027).toDateString(), new Date(2027, 2, 28).toDateString());
  const f = festivi(2027);
  assert.ok(f.has("2027-03-29"), "lunedì dell'Angelo");
  assert.ok(f.has("2027-10-04"), "San Francesco dal 2026");
  assert.ok(!festivi(2025).has("2025-10-04"));
  assert.ok(f.has("2027-12-08"));
});

test("10 giorni lavorativi: salta weekend e festivi", () => {
  // venerdì 4/12/2026: l'8 dicembre è festivo
  assert.equal(scadenzaAnnotazione("2026-12-04"), "2026-12-21");
  // lunedì 22/12/2026: 25 e 26 dicembre, 1 e 6 gennaio
  assert.equal(scadenzaAnnotazione("2026-12-22"), "2027-01-08");
  assert.equal(piuGiorniLavorativi("2027-03-26", 1), "2027-03-30", "dopo il venerdì salta weekend e Pasquetta");
});

test("date: differenza e mesi", () => {
  assert.equal(giorniTra("2026-12-01", "2026-12-31"), 30);
  assert.equal(giorniTra("2026-03-28", "2026-03-30"), 2, "cambio dell'ora legale");
  assert.equal(piuMesi("2026-11-30", 3), "2027-02-28");
  assert.equal(piuMesi("2026-01-15", 12), "2027-01-15");
});

const mov = (o) => ({ annullato: false, ...o });
const MOVIMENTI = [
  mov({ id: "1", tipo: "carico", anno: 2026, numero: 1, data: "2026-09-01", rifiuto: "r1", quantita: 30 }),
  mov({ id: "2", tipo: "carico", anno: 2026, numero: 2, data: "2026-10-01", rifiuto: "r1", quantita: 20 }),
  mov({ id: "3", tipo: "carico", anno: 2026, numero: 3, data: "2026-10-05", rifiuto: "r2", quantita: 5 }),
  mov({ id: "4", tipo: "scarico", anno: 2026, numero: 4, data: "2026-10-20", rifiuto: "r1", quantita: 40 }),
  mov({ id: "5", tipo: "carico", anno: 2026, numero: 5, data: "2026-11-01", rifiuto: "r2", quantita: 9, annullato: true })
];

test("numerazione progressiva su base annua", () => {
  assert.equal(prossimoNumero(MOVIMENTI, 2026), 6, "il numero di un movimento annullato non si riusa");
  assert.equal(prossimoNumero(MOVIMENTI, 2027), 1);
  assert.equal(prossimoNumero([], 2026), 1);
});

test("giacenze: gli scarichi consumano i carichi più vecchi", () => {
  const g = giacenze(MOVIMENTI);
  assert.deepEqual(g.r1, { quantita: 10, dal: "2026-10-01" });
  assert.deepEqual(g.r2, { quantita: 5, dal: "2026-10-05" }, "il movimento annullato non conta");
});

test("carichi aperti per il campo 5 dello scarico", () => {
  assert.deepEqual(carichiAperti(MOVIMENTI, "r1").map((c) => [c.numero, c.resto]), [[2, 10]]);
  assert.deepEqual(carichiAperti(MOVIMENTI, "r2").map((c) => c.numero), [3]);
  assert.deepEqual(carichiAperti(MOVIMENTI, "r9"), []);
});

test("deposito temporaneo: tre mesi o un anno", () => {
  assert.equal(scadenzaDeposito("2026-10-01"), "2027-01-01");
  assert.equal(scadenzaDeposito("2026-10-01", "quantitativo"), "2027-10-01");
  assert.equal(scadenzaDeposito(""), "");
});

test("obblighi: rifiuti pericolosi, sempre registro e iscrizione", () => {
  const o = obblighi({ attivita: "artigianale", dipendenti: 2, pericolosi: true });
  assert.equal(o.registro, true);
  assert.equal(o.iscrizione, true);
  assert.equal(o.scadenza, "2026-02-13");
});

test("obblighi: soglie dei dipendenti per le fasce di iscrizione", () => {
  assert.equal(obblighi({ attivita: "industriale", dipendenti: 60, pericolosi: false }).scadenza, "2025-02-13");
  assert.equal(obblighi({ attivita: "industriale", dipendenti: 30, pericolosi: false }).scadenza, "2025-08-14");
  assert.equal(obblighi({ attivita: "industriale", dipendenti: 11, pericolosi: false }).registro, true);
});

test("obblighi: non pericolosi con al massimo 10 dipendenti, o da commercio e servizi, nessun registro", () => {
  assert.equal(obblighi({ attivita: "artigianale", dipendenti: 10, pericolosi: false }).registro, false);
  assert.equal(obblighi({ attivita: "commerciale", dipendenti: 80, pericolosi: false }).registro, false);
  assert.equal(obblighi({ attivita: "edilizia", dipendenti: 25, pericolosi: false }).registro, false);
});

test("obblighi: agricoltura e gestori di rifiuti", () => {
  assert.equal(obblighi({ attivita: "agricola", dipendenti: 0, pericolosi: true, agricoloPiccolo: true }).registro, false);
  const a = obblighi({ attivita: "agricola", dipendenti: 3, pericolosi: true });
  assert.equal(a.registro, true);
  assert.equal(a.iscrizione, false);
  assert.ok(a.motivi.some((m) => /tre anni/.test(m)));
  assert.equal(obblighi({ attivita: "rifiuti", dipendenti: 1, pericolosi: false }).registro, true);
});

const RIFIUTO = { id: "r1", nome: "Stracci", codice: "15 02 02", pericoloso: true, hp: ["HP14"], stato: "S", provenienza: "11", unita: "kg", destinazione: "D15" };

test("campi da scrivere su RENTRI per un carico", () => {
  const c = Object.fromEntries(campiRegistro({ tipo: "carico", numero: 3, anno: 2026, data: "2026-12-01", dataRegistrazione: "2026-12-04", quantita: 12.5 }, RIFIUTO));
  assert.equal(c["Campo 1 · Registrazione n."], "3/2026");
  assert.equal(c["Campo 2 · Del"], "04/12/2026");
  assert.match(c["Campo 3 · Carico"], /^DT/);
  assert.equal(c["Campo 8 · Codice EER"], "15 02 02*");
  assert.match(c["Campo 9 · Provenienza"], /^11 – Lavorazioni artigianali/);
  assert.equal(c["Campo 11 · Caratteristiche di pericolo"], "HP14");
  assert.match(c["Campo 12 · Stato fisico"], /^S – Solido/);
  assert.equal(c["Campo 13 · Quantità"], "12,5");
  assert.equal(c["Campo 14 · Unità di misura"], "kg");
  assert.equal(c["Campo 4 · Scarico"], undefined);
  const da = Object.fromEntries(campiRegistro({ tipo: "carico", numero: 3, anno: 2026, data: "2026-12-04", quantita: 1 }, RIFIUTO));
  assert.match(da["Campo 2 · Del"], /entro il 21\/12\/2026/, "senza data di registrazione ricorda il termine");
});

test("campi da scrivere su RENTRI per uno scarico con FIR", () => {
  const c = Object.fromEntries(campiRegistro({ tipo: "scarico", numero: 4, anno: 2026, data: "2026-12-04", quantita: 40, riferimenti: "1/2026, 2/2026", fir: "ABC 123", dataTrasporto: "2026-12-04" }, RIFIUTO));
  assert.match(c["Campo 4 · Scarico"], /^aT/);
  assert.equal(c["Campo 5 · Riferimento operazione"], "1/2026, 2/2026");
  assert.equal(c["Campo 15 · Destinato a"], "D15");
  assert.equal(c["Campo 22 · Numero formulario"], "ABC 123");
  assert.equal(c["Campo 23 · Data inizio trasporto"], "04/12/2026");
});

test("carico fuori sede e codice che finisce in 99", () => {
  const c = Object.fromEntries(campiRegistro({ tipo: "carico", numero: 1, anno: 2026, data: "2026-12-04", quantita: 1, fuoriSede: true }, { ...RIFIUTO, codice: "20 03 99", pericoloso: false }));
  assert.match(c["Campo 3 · Carico"], /^RE/);
  assert.ok(c["Campo 10 · Descrizione"]);
  assert.equal(c["Campo 11 · Caratteristiche di pericolo"], undefined);
});

test("CSV del registro", () => {
  const csv = esportaCSV(MOVIMENTI, [RIFIUTO, { id: "r2", nome: 'Cartone "piccolo"', codice: "15 01 01", pericoloso: false, unita: "kg" }]);
  const r = csv.replace(/^﻿/, "").split("\r\n");
  assert.equal(r.length, 6);
  assert.ok(r[0].startsWith('"numero";"anno";"data";"tipo";"causale";"codice_eer"'));
  assert.ok(r[1].includes('"DT"') && r[1].includes('"15 02 02"') && r[1].includes('"si"'));
  assert.ok(r[3].includes('"Cartone ""piccolo"""'));
  assert.ok(r[4].includes('"aT"'));
});

test("generatore dell'elenco: asterisco su riga a sé e sostituzione delle batterie", () => {
  const xhtml = "<p>01</p><p>RIFIUTI DI PROVA</p><p>01 01</p><p>sottocapitolo</p><p>01 01 01</p><p>voce uno</p><p>01 01 02*</p><p>voce pericolosa</p><p>16 06 05</p><p>vecchia</p><p>16 06 07</p><p>*</p><p>nuova pericolosa</p>";
  const v = leggiVoci(righe(xhtml));
  assert.deepEqual(v.map((x) => [x[0], x[2]]), [["01", false], ["01 01", false], ["01 01 01", false], ["01 01 02", true], ["16 06 05", false], ["16 06 07", true]]);
  const { elenco } = applicaBatterie(v.filter((x) => x[0] !== "16 06 07"), [["16 06 07", "litio", true]]);
  assert.ok(!elenco.some((x) => x[0] === "16 06 05"));
  assert.ok(elenco.some((x) => x[0] === "16 06 07"));
});

import { unisciRemoto } from "../rifiuti/norme.js";
test("unisciRemoto: unisce rifiuti e movimenti senza perdere annotazioni", () => {
  const db = { rifiuti: [{ id: "r1" }], movimenti: [{ id: "m1" }], profilo: { ragione: "Ditta" } };
  const c = unisciRemoto(db, { rifiuti: [{ id: "r1" }, { id: "r2" }], movimenti: [{ id: "m1", annotato: "2026-01-02" }, { id: "m2" }], profilo: { ragione: "X", cf: "123" } });
  assert.deepEqual(c, { rifiuti: 1, movimenti: 2 });
  assert.equal(db.movimenti[0].annotato, "2026-01-02");
  assert.deepEqual(db.profilo, { ragione: "Ditta", cf: "123" });
  assert.throws(() => unisciRemoto(db, {}));
});

import { numeriDoppi } from "../rifiuti/norme.js";
test("numeriDoppi: segnala lo stesso numero usato due volte, ignora gli annullati", () => {
  assert.deepEqual(numeriDoppi([{ numero: 1, anno: 2026 }, { numero: 1, anno: 2026 }, { numero: 2, anno: 2026 }, { numero: 2, anno: 2026, annullato: true }, { numero: 1, anno: 2025 }]), ["1/2026"]);
});
