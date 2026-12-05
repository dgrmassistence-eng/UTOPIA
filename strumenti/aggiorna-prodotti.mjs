/* UTOPIA · Quaderno di campagna — aggiorna l'elenco dei prodotti fitosanitari.
   Fonte: Ministero della Salute, banca dati dei prodotti fitosanitari, dati aperti
   (https://www.dati.salute.gov.it/it/dataset/fitosanitari/), Italian Open Data Licence v2.0.
   Uso:  node strumenti/aggiorna-prodotti.mjs [file.csv]
   Senza argomenti scarica l'ultimo CSV pubblicato. Scrive quaderno/prodotti.json.
   Tiene i prodotti non revocati e quelli revocati negli ultimi anni, così l'app può avvisare. */
import { readFile, writeFile } from "node:fs/promises";

const PAGINA = "https://www.dati.salute.gov.it/it/dataset/fitosanitari/";
const BASE = "https://www.dati.salute.gov.it";
const REVOCATI_DAL = 2020;

async function scarica() {
  const html = await (await fetch(PAGINA)).text();
  const link = html.match(/href="([^"]+PROD_FTS_[^"]+\.csv)"/);
  if (!link) throw new Error("Link al CSV non trovato nella pagina dei dati aperti");
  const url = new URL(link[1], BASE).href;
  console.log("Scarico", url);
  return { testo: await (await fetch(url)).text(), fonte: url };
}

/* Alcuni nomi arrivano con lettere accentate codificate due volte (es. «COÃ\u0096PERATIEF»). */
function ripara(s) {
  if (!/[ÃÂ]/.test(s)) return s;
  try { const r = Buffer.from(s, "latin1").toString("utf8"); return r.includes("�") ? s : r; } catch { return s; }
}
const vuoto = (s) => (s && s.trim() !== "-" ? ripara(s.trim()) : "");
const iso = (d) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d || ""); return m ? `${m[3]}-${m[2]}-${m[1]}` : ""; };

export function converti(csv) {
  const righe = csv.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const intest = righe.shift().split(";");
  const c = (nome) => intest.indexOf(nome);
  const I = {
    reg: c("num_registrazione"), nome: c("denominazione_prodotto"), tit: c("ragione_sociale"),
    att: c("attivita"), sost: c("sostanze_attive"), stato: c("stato_amministrativo"),
    scad: c("data_scadenza_autorizzazione"), rev: c("data_decorrenza_revoca")
  };
  if (Object.values(I).some((i) => i < 0)) throw new Error("Il CSV ha colonne diverse dal previsto: " + intest.join(","));
  const prodotti = [];
  for (const r of righe) {
    const f = r.split(";");
    const stato = vuoto(f[I.stato]);
    const revoca = iso(f[I.rev]);
    if (stato === "Revocato" && !(revoca && Number(revoca.slice(0, 4)) >= REVOCATI_DAL)) continue;
    // [registrazione, nome, titolare, attività, sostanze attive, stato, scadenza, revoca]
    prodotti.push([vuoto(f[I.reg]), vuoto(f[I.nome]), vuoto(f[I.tit]), vuoto(f[I.att]), vuoto(f[I.sost]).split("|").join(", "), stato, iso(f[I.scad]), revoca]);
  }
  prodotti.sort((a, b) => a[1].localeCompare(b[1], "it"));
  return prodotti;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { testo, fonte } = process.argv[2] ? { testo: await readFile(process.argv[2], "utf8"), fonte: process.argv[2] } : await scarica();
  const prodotti = converti(testo);
  const data = (fonte.match(/(\d{8})\.csv/) || [])[1];
  const aggiornato = data ? `${data.slice(0, 4)}-${data.slice(4, 6)}-${data.slice(6)}` : new Date().toISOString().slice(0, 10);
  const out = {
    formato: "utopia.quaderno.prodotti.v1",
    aggiornato,
    fonte: "Ministero della Salute, banca dati prodotti fitosanitari (dati aperti, IODL 2.0)",
    campi: ["registrazione", "nome", "titolare", "attivita", "sostanze", "stato", "scadenza", "revoca"],
    prodotti
  };
  await writeFile(new URL("../quaderno/prodotti.json", import.meta.url), JSON.stringify(out));
  console.log(`Scritti ${prodotti.length} prodotti, dati del ${aggiornato}.`);
}
