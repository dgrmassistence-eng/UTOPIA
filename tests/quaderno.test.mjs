import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  quantitaTotale, dataMinimaRaccolta, mancanti, cercaProdotti, avvisiProdotto, itData, prodotto,
  contenuto, aggiungiEvento, verificaCatena, esportaCSV, esportaJSON, nuoviDaBackup, ordina, COLTURE, UNITA, FORMATO
} from "../quaderno/registro.js";
import { converti } from "../strumenti/aggiorna-prodotti.mjs";

const completo = () => ({
  id: "t1", stato: "registrato", uso: "campo", luogo: "Vigna sotto casa", riferimento: "Fg. 12 part. 345",
  superficie: "2,4", coltura: "Vite", eppo: "VITVI", bbch: "65",
  prodotto: { nome: "PRODOTTO PROVA", registrazione: "012345" },
  dose: "2,5", unita: "l/ha", data: "2027-03-12", ora: "07:30", avversita: "peronospora", carenza: "21"
});

test("quantità: dose per ettaro × ettari, con la virgola italiana", () => {
  assert.deepEqual(quantitaTotale({ dose: "2,5", unita: "l/ha", superficie: "2,4" }), { quantita: 6, misura: "l" });
  assert.deepEqual(quantitaTotale({ dose: 1.2, unita: "kg/ha", superficie: 0.5 }), { quantita: 0.6, misura: "kg" });
});

test("quantità: concentrazione per ettolitro usa il volume di miscela", () => {
  // 150 ml/hl, 1000 l/ha = 10 hl/ha → 1500 ml/ha; su 2 ha = 3000 ml = 3 l
  assert.deepEqual(quantitaTotale({ dose: 150, unita: "ml/hl", acqua: 1000, superficie: 2 }), { quantita: 3, misura: "l" });
  assert.equal(quantitaTotale({ dose: 150, unita: "ml/hl", superficie: 2 }), null);
});

test("quantità: concia per 100 kg di seme", () => {
  assert.deepEqual(quantitaTotale({ dose: 200, unita: "ml/100 kg", seme: 250 }), { quantita: 500, misura: "ml" });
});

test("quantità: dati mancanti o sbagliati danno null", () => {
  assert.equal(quantitaTotale({ dose: "", unita: "l/ha", superficie: 2 }), null);
  assert.equal(quantitaTotale({ dose: 2, unita: "boh", superficie: 2 }), null);
  assert.equal(quantitaTotale({ dose: -1, unita: "l/ha", superficie: 2 }), null);
});

test("data minima di raccolta: si contano i giorni dopo il trattamento, anche a cavallo del mese", () => {
  assert.equal(dataMinimaRaccolta("2027-03-12", 21), "2027-04-02");
  assert.equal(dataMinimaRaccolta("2027-12-20", "15"), "2028-01-04");
  assert.equal(dataMinimaRaccolta("2028-02-28", 1), "2028-02-29");
  assert.equal(dataMinimaRaccolta("2027-03-12", 0), "2027-03-12");
  assert.equal(dataMinimaRaccolta("2027-03-12", ""), "");
  assert.equal(dataMinimaRaccolta("", 7), "");
  assert.equal(dataMinimaRaccolta("2027-03-12", 2.5), "");
});

test("un trattamento completo non ha campi mancanti", () => {
  assert.deepEqual(mancanti(completo()), []);
});

test("mancanti elenca i campi del regolamento UE", () => {
  const m = mancanti({});
  for (const campo of ["prodotto", "numero di registrazione del prodotto", "data", "dose", "appezzamento o luogo", "superficie trattata", "coltura"]) assert.ok(m.includes(campo), campo);
  assert.ok(mancanti({ ...completo(), unita: "ml/hl" }).includes("volume d'acqua per ettaro"));
  const concia = { ...completo(), uso: "sementi", unita: "g/100 kg", superficie: "" };
  assert.ok(mancanti(concia).includes("kg di seme"));
  assert.deepEqual(mancanti({ ...concia, seme: "300" }), []);
});

const RIGHE = [
  ["001234", "RAMEX BLU", "DITTA A", "FUNGICIDA", "COPPER OXYCHLORIDE", "Autorizzato", "2030-12-31", ""],
  ["005678", "ZOLFO VENTILATO", "DITTA B", "FUNGICIDA", "SULPHUR (ZOLFO)", "Ri-registrato", "2027-07-31", ""],
  ["009999", "RAMEX VECCHIO", "DITTA A", "FUNGICIDA", "COPPER OXYCHLORIDE", "Revocato", "", "2025-06-30"],
  ["012345", "SUPER RAME", "DITTA C", "FUNGICIDA", "COPPER HYDROXIDE", "Autorizzato", "2026-01-31", ""]
];

test("ricerca prodotti per nome, numero e sostanza attiva", () => {
  assert.equal(cercaProdotti(RIGHE, "ramex")[0].nome, "RAMEX BLU", "l'autorizzato prima del revocato");
  assert.equal(cercaProdotti(RIGHE, "5678")[0].nome, "ZOLFO VENTILATO");
  assert.equal(cercaProdotti(RIGHE, "005678")[0].registrazione, "005678");
  assert.equal(cercaProdotti(RIGHE, "zolfo")[0].nome, "ZOLFO VENTILATO");
  assert.ok(cercaProdotti(RIGHE, "copper").length === 3);
  assert.deepEqual(cercaProdotti(RIGHE, "r"), [], "serve almeno due caratteri");
  assert.ok(cercaProdotti(RIGHE, "Ramèx").length >= 2, "gli accenti non contano");
});

test("avvisi su prodotti revocati o scaduti", () => {
  assert.deepEqual(avvisiProdotto(prodotto(RIGHE[0]), "2027-03-12"), []);
  assert.match(avvisiProdotto(prodotto(RIGHE[2]), "2027-03-12")[0], /revocato dal 30\/06\/2025/);
  assert.match(avvisiProdotto(prodotto(RIGHE[3]), "2027-03-12")[0], /scaduta il 31\/01\/2026/);
  assert.deepEqual(avvisiProdotto(prodotto(RIGHE[3]), "2025-12-01"), [], "prima della scadenza nessun avviso");
  assert.deepEqual(avvisiProdotto(null, "2027-03-12"), []);
});

test("date in formato italiano", () => {
  assert.equal(itData("2027-03-12"), "12/03/2027");
  assert.equal(itData(""), "");
});

test("catena delle impronte: integra, poi rotta se si cambia un dato fuori dall'app", async () => {
  const t = completo();
  const catena = [];
  await aggiungiEvento(catena, { tipo: "registrazione", id: t.id, t: 1, dati: contenuto(t) });
  assert.equal(catena[0].h.length, 64);
  assert.equal(await verificaCatena(catena, [t]), true);
  t.dose = "5";
  assert.equal(await verificaCatena(catena, [t]), false, "dose cambiata senza correzione");
  await aggiungiEvento(catena, { tipo: "correzione", id: t.id, t: 2, dati: contenuto(t), motivo: "errore" });
  assert.equal(await verificaCatena(catena, [t]), true, "la correzione registrata rimette in ordine");
  catena[0].t = 99;
  assert.equal(await verificaCatena(catena, [t]), false, "evento manomesso");
});

test("trattamento eliminato: non deve più comparire come registrato", async () => {
  const t = completo(); const catena = [];
  await aggiungiEvento(catena, { tipo: "registrazione", id: t.id, t: 1, dati: contenuto(t) });
  await aggiungiEvento(catena, { tipo: "eliminazione", id: t.id, t: 2, motivo: "doppio" });
  assert.equal(await verificaCatena(catena, [t]), false);
  assert.equal(await verificaCatena(catena, [{ ...t, stato: "eliminato" }]), true);
});

test("CSV: intestazione, separatore ; e solo i registrati, dal più recente", () => {
  const a = completo(); const b = { ...completo(), id: "t2", data: "2027-04-01", luogo: 'Campo "grande"' };
  const csv = esportaCSV([a, b, { ...completo(), id: "t3", stato: "eliminato" }]);
  const righe = csv.replace(/^﻿/, "").split("\r\n");
  assert.equal(righe.length, 3);
  assert.ok(righe[0].startsWith('"data";"ora_inizio";"tipo_uso";"prodotto";"n_registrazione"'));
  assert.ok(righe[1].includes('"Campo ""grande"""'), "virgolette raddoppiate e ordine per data");
  assert.ok(righe[2].includes('"Pieno campo"'));
});

test("JSON: formato dichiarato, campi del regolamento, niente campi vuoti", () => {
  const j = JSON.parse(esportaJSON({ azienda: { nome: "Az. Prova" }, trattamenti: [completo()], catena: [] }, new Date("2027-03-12T10:00:00Z")));
  assert.equal(j.formato, FORMATO);
  assert.equal(j.trattamenti[0].n_registrazione, "012345");
  assert.equal(j.trattamenti[0].codice_eppo, "VITVI");
  assert.equal(j.trattamenti[0].bbch, "65");
  assert.equal(j.trattamenti[0].seme_kg, undefined);
});

test("ordinamento per data e ora", () => {
  const l = ordina([{ data: "2027-03-01", ora: "08:00" }, { data: "2027-03-02" }, { data: "2027-03-01", ora: "17:00" }]);
  assert.deepEqual(l.map((x) => x.data + (x.ora || "")), ["2027-03-02", "2027-03-0117:00", "2027-03-0108:00"]);
});

test("ripristino da backup: aggiunge solo ciò che manca", () => {
  const db = { trattamenti: [{ id: "a" }], appezzamenti: [{ id: "x" }] };
  const n = nuoviDaBackup(db, JSON.stringify({ formato: FORMATO + ".backup", trattamenti: [{ id: "a" }, { id: "b" }], appezzamenti: [{ id: "x" }, { id: "y" }] }));
  assert.deepEqual(n.trattamenti.map((t) => t.id), ["b"]);
  assert.deepEqual(n.appezzamenti.map((a) => a.id), ["y"]);
  assert.throws(() => nuoviDaBackup(db, JSON.stringify({ formato: "altro" })));
});

test("colture: codici EPPO di 5 lettere, senza doppioni", () => {
  for (const [, c] of COLTURE) assert.match(c, /^[A-Z]{5}$/);
  assert.equal(new Set(COLTURE.map(([n]) => n)).size, COLTURE.length);
  assert.ok(Object.keys(UNITA).length >= 6);
});

test("conversione del CSV del Ministero: tiene autorizzati e revocati recenti", () => {
  const csv = [
    "num_registrazione;denominazione_prodotto;ragione_sociale;attivita;sostanze_attive;stato_amministrativo;data_scadenza_autorizzazione;data_decorrenza_revoca",
    "000001;VECCHIO;DITTA;FUNGICIDA;X;Revocato;-;14/07/1983",
    "000002;NUOVO;UPL HOLDINGS COÃ\u0096PERATIEF U.A.;FUNGICIDA;MCPA|2,4-D;Autorizzato;31/12/2030;-",
    "000003;REVOCATO DA POCO;DITTA;INSETTICIDA;Y;Revocato;-;30/06/2025"
  ].join("\n");
  const p = converti(csv);
  assert.deepEqual(p.map((r) => r[0]), ["000002", "000003"]);
  assert.equal(p[0][2], "UPL HOLDINGS COÖPERATIEF U.A.");
  assert.equal(p[0][4], "MCPA, 2,4-D");
  assert.equal(p[0][6], "2030-12-31");
  assert.equal(p[1][7], "2025-06-30");
});

test("l'elenco dei prodotti incluso nell'app è valido", async () => {
  const d = JSON.parse(await readFile(new URL("../quaderno/prodotti.json", import.meta.url), "utf8"));
  assert.equal(d.formato, "utopia.quaderno.prodotti.v1");
  assert.match(d.aggiornato, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(d.prodotti.length > 1000);
  for (const r of d.prodotti.slice(0, 50)) { assert.equal(r.length, 8); assert.match(r[0], /^\d+$/); }
});

import { leggiStorico, modelloStorico, dataISO, righeCSV } from "../quaderno/registro.js";

test("storico: date italiane e ISO, date impossibili scartate", () => {
  assert.equal(dataISO("12/04/2025"), "2025-04-12");
  assert.equal(dataISO("3-5-24"), "2024-05-03");
  assert.equal(dataISO("2024-06-01"), "2024-06-01");
  assert.equal(dataISO("31/02/2024"), "");
  assert.equal(dataISO("aprile"), "");
});

test("storico: CSV di Excel con ; o , e virgolette", () => {
  assert.deepEqual(righeCSV('﻿Data;Prodotto\r\n01/02/2024;"RAME; 20%"\r\n'), [["Data", "Prodotto"], ["01/02/2024", "RAME; 20%"]]);
  assert.deepEqual(righeCSV("Data,Prodotto\n01/02/2024,\"Zolfo \"\"ventilato\"\"\"\n\n"), [["Data", "Prodotto"], ["01/02/2024", 'Zolfo "ventilato"']]);
});

test("storico: il modello si rilegge, la riga d'esempio si salta, doppioni e righe sbagliate a parte", () => {
  const testo = modelloStorico() + "\r\n03/05/24;Oliveto;1,5;Olivo;Rame;1234;3;kg/ha;occhio di pavone;;;\r\n31/02/24;X;;;Y;;;;;;;\r\n2024-06-01;Vigna;2;vite;zolfo;;5;KG/HA;oidio;5;Mario;\r\n03/05/2024;Oliveto;1,5;Olivo;Rame;1234;3;kg/ha;;;;\r\n01/01/2099;Vigna;;;Rame;;;;;;;";
  const r = leggiStorico(testo, [], "2026-12-06");
  assert.equal(r.trattamenti.length, 2);
  assert.equal(r.doppi, 1);
  assert.deepEqual(r.scartate.map((x) => x.motivo), ["data non valida («31/02/24»)", "data nel futuro"]);
  const [olio, vigna] = r.trattamenti;
  assert.equal(olio.data, "2024-05-03");
  assert.equal(olio.eppo, "OLVEU");
  assert.equal(olio.quantita, 4.5);
  assert.equal(vigna.unita, "kg/ha");
  assert.equal(vigna.raccoltaDal, "2024-06-06");
  // già nel registro: non si ripete
  const di_nuovo = leggiStorico(testo, r.trattamenti.map((t) => ({ ...t, stato: "registrato" })), "2026-12-06");
  assert.equal(di_nuovo.trattamenti.length, 0);
});

test("storico: senza colonne Data e Prodotto il file è rifiutato; l'export dell'app si rilegge", () => {
  assert.throws(() => leggiStorico("Nome;Cognome\nA;B"), /colonne/);
  const csv = esportaCSV([{ ...completo(), id: "x" }]);
  const r = leggiStorico(csv, [], "2030-01-01");
  assert.equal(r.trattamenti.length, 1);
  assert.equal(r.trattamenti[0].prodotto.registrazione, "012345");
  assert.equal(r.trattamenti[0].luogo, "Vigna sotto casa");
  assert.equal(r.trattamenti[0].uso, "campo");
});
