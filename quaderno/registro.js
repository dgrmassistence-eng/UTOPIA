/* UTOPIA · Georgica (quaderno di campagna) — la logica del registro, senza dipendenze (usata dall'app e dai test).

   Norma: Regolamento (UE) 1107/2009, art. 67, e Regolamento di esecuzione (UE) 2023/564, che fissa
   contenuto e formato del registro elettronico dei trattamenti. In Italia il formato elettronico è obbligatorio
   dal 1° gennaio 2027 (proroga concessa dal Reg. (UE) 2025/2203). Per ogni uso si registrano:
   - nome del prodotto e numero di autorizzazione;
   - data e, se pertinente, ora di inizio;
   - dose applicata, con l'unità di misura;
   - luogo trattato (appezzamento, riferimento catastale o di fascicolo);
   - superficie o quantità trattata;
   - coltura (codice EPPO) e fase di sviluppo (BBCH), se pertinente.
   L'app aggiunge avversità, tempo di carenza e operatore: le regole italiane li chiedono già e costano poco.
   Le linee guida italiane sul formato non sono ancora uscite: l'export segue i campi del regolamento UE. */

export const FORMATO = "utopia.quaderno.v1";

export const USI = [
  ["campo", "Pieno campo"],
  ["serra", "Serra o ambiente protetto"],
  ["sementi", "Concia delle sementi"],
  ["postraccolta", "Post-raccolta o magazzino"],
  ["altro", "Altro uso"]
];

/* Unità di dose. «ha»: la dose va moltiplicata per gli ettari; «hl»: concentrazione nella miscela,
   serve il volume d'acqua per ettaro; «q»: concia, per 100 kg di seme. */
export const UNITA = {
  "l/ha": { per: "ha", misura: "l" },
  "kg/ha": { per: "ha", misura: "kg" },
  "ml/ha": { per: "ha", misura: "ml" },
  "g/ha": { per: "ha", misura: "g" },
  "ml/hl": { per: "hl", misura: "ml" },
  "g/hl": { per: "hl", misura: "g" },
  "ml/100 kg": { per: "q", misura: "ml" },
  "g/100 kg": { per: "q", misura: "g" }
};

/* Colture più comuni in Italia, con il codice EPPO (verificati su gd.eppo.int, dicembre 2026). */
export const COLTURE = [
  ["Vite", "VITVI"], ["Olivo", "OLVEU"], ["Frumento tenero", "TRZAX"], ["Frumento duro", "TRZDU"],
  ["Mais", "ZEAMX"], ["Orzo", "HORVX"], ["Avena", "AVESA"], ["Segale", "SECCE"], ["Triticale", "TTLSS"],
  ["Riso", "ORYSA"], ["Sorgo", "SORVU"], ["Soia", "GLXMA"], ["Girasole", "HELAN"], ["Colza", "BRSNN"],
  ["Barbabietola da zucchero", "BEAVA"], ["Erba medica", "MEDSA"], ["Tabacco", "NIOTA"], ["Luppolo", "HUMLU"],
  ["Melo", "MABSD"], ["Pero", "PYUCO"], ["Cotogno", "CYDOB"], ["Pesco e nettarina", "PRNPS"], ["Albicocco", "PRNAR"],
  ["Ciliegio dolce", "PRNAV"], ["Ciliegio acido", "PRNCE"], ["Susino", "PRNDO"], ["Mandorlo", "PRNDU"],
  ["Nocciolo", "CYLAV"], ["Noce", "IUGRE"], ["Fico", "FIUCA"], ["Actinidia (kiwi verde)", "ATIDE"],
  ["Actinidia (kiwi giallo)", "ATICH"], ["Arancio", "CIDSI"], ["Limone", "CIDLI"], ["Mandarino e clementine", "CIDRE"],
  ["Pompelmo", "CIDPA"], ["Fragola", "FRAAN"], ["Pomodoro", "LYPES"], ["Patata", "SOLTU"], ["Melanzana", "SOLME"],
  ["Peperone", "CPSAN"], ["Zucchino", "CUUPE"], ["Cetriolo", "CUMSA"], ["Melone", "CUMME"], ["Anguria", "CITLA"],
  ["Lattuga", "LACSA"], ["Spinacio", "SPQOL"], ["Carciofo", "CYUSC"], ["Cipolla", "ALLCE"], ["Aglio", "ALLSA"],
  ["Carota", "DAUCA"], ["Cavolfiore", "BRSOB"], ["Cavolo cappuccio", "BRSOL"], ["Cavolo di Bruxelles", "BRSOF"],
  ["Pisello", "PIBSX"], ["Fagiolo", "PHSVX"], ["Fava", "VICFX"], ["Loietto", "LOLSS"]
];

/* Fasi principali della scala BBCH (la seconda cifra del codice indica la fase secondaria). */
export const BBCH = [
  ["0", "Germinazione, germogliamento"], ["1", "Sviluppo delle foglie"], ["2", "Accestimento o ramificazione"],
  ["3", "Levata o allungamento dei germogli"], ["4", "Sviluppo delle parti raccolte"], ["5", "Comparsa dell'infiorescenza"],
  ["6", "Fioritura"], ["7", "Sviluppo dei frutti"], ["8", "Maturazione"], ["9", "Senescenza, riposo"]
];

const numero = (x) => {
  if (x === undefined || x === null || x === "") return NaN;
  return typeof x === "number" ? x : Number(String(x).replace(",", "."));
};
const arrotonda = (n, cifre = 3) => Math.round(n * 10 ** cifre) / 10 ** cifre;

/**
 * Quantità totale di prodotto da usare (o usata).
 * @param {object} t
 * @param {number|string} t.dose        dose nell'unità indicata
 * @param {string} t.unita              una chiave di UNITA
 * @param {number|string} t.superficie  ettari trattati (per le unità /ha e /hl)
 * @param {number|string} [t.acqua]     volume di miscela in litri per ettaro (per le unità /hl)
 * @param {number|string} [t.seme]      kg di seme conciato (per le unità /100 kg)
 * @returns {{quantita:number, misura:string}|null}  null se mancano dati
 */
export function quantitaTotale(t) {
  const u = UNITA[t.unita];
  const dose = numero(t.dose);
  if (!u || !(dose > 0)) return null;
  let q;
  if (u.per === "ha") { const ha = numero(t.superficie); if (!(ha > 0)) return null; q = dose * ha; }
  else if (u.per === "hl") { const ha = numero(t.superficie), l = numero(t.acqua); if (!(ha > 0) || !(l > 0)) return null; q = dose * (l / 100) * ha; }
  else { const kg = numero(t.seme); if (!(kg > 0)) return null; q = dose * (kg / 100); }
  // Oltre 1000 ml o g si passa a l o kg, più leggibile.
  if ((u.misura === "ml" || u.misura === "g") && q >= 1000) return { quantita: arrotonda(q / 1000), misura: u.misura === "ml" ? "l" : "kg" };
  return { quantita: arrotonda(q), misura: u.misura };
}

/** «2027-03-12» + 21 giorni → «2027-04-02». Restituisce "" se mancano dati. Il giorno del trattamento non conta. */
export function dataMinimaRaccolta(dataTrattamento, carenzaGiorni) {
  const g = numero(carenzaGiorni);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataTrattamento || "");
  if (!m || !(g >= 0) || !Number.isInteger(g)) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + g));
  return d.toISOString().slice(0, 10);
}

/** Campi obbligatori mancanti, in parole semplici. Vuoto = trattamento completo. */
export function mancanti(t) {
  const m = [];
  if (!t.uso) m.push("tipo di uso");
  if (!t.prodotto?.nome) m.push("prodotto");
  if (!t.prodotto?.registrazione) m.push("numero di registrazione del prodotto");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.data || "")) m.push("data");
  if (!(numero(t.dose) > 0)) m.push("dose");
  if (!UNITA[t.unita]) m.push("unità della dose");
  if (!t.luogo) m.push("appezzamento o luogo");
  if (t.uso === "sementi" || t.uso === "postraccolta") { if (!(numero(t.seme) > 0) && !(numero(t.superficie) > 0)) m.push("quantità trattata"); }
  else if (!(numero(t.superficie) > 0)) m.push("superficie trattata");
  if (UNITA[t.unita]?.per === "hl" && !(numero(t.acqua) > 0)) m.push("volume d'acqua per ettaro");
  if (UNITA[t.unita]?.per === "q" && !(numero(t.seme) > 0)) m.push("kg di seme");
  if (!t.coltura) m.push("coltura");
  return m;
}

/* ---------- prodotti fitosanitari ---------- */

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

/** Riga compatta di prodotti.json → oggetto. */
export function prodotto(riga) {
  const [registrazione, nome, titolare, attivita, sostanze, stato, scadenza, revoca] = riga;
  return { registrazione, nome, titolare, attivita, sostanze, stato, scadenza, revoca };
}

/** Cerca per nome, numero di registrazione o sostanza attiva. Prima i nomi che iniziano con la ricerca, poi gli autorizzati. */
export function cercaProdotti(righe, testo, max = 20) {
  const q = norm(testo);
  if (q.length < 2) return [];
  const soloCifre = /^\d+$/.test(q);
  const trovati = [];
  for (const r of righe) {
    const nome = norm(r[1]);
    let punti = 0;
    if (soloCifre && r[0].replace(/^0+/, "") === q.replace(/^0+/, "")) punti = 100;
    else if (nome === q) punti = 90;
    else if (nome.startsWith(q)) punti = 80;
    else if (nome.includes(q)) punti = 60;
    else if (norm(r[4]).includes(q)) punti = 40;
    else if (soloCifre && r[0].includes(q)) punti = 30;
    if (!punti) continue;
    if (r[5] === "Revocato" || r[5] === "Scaduto" || r[5] === "Sospeso") punti -= 20;
    trovati.push([punti, r]);
  }
  trovati.sort((a, b) => b[0] - a[0] || a[1][1].localeCompare(b[1][1], "it"));
  return trovati.slice(0, max).map(([, r]) => prodotto(r));
}

/** Avvisi su un prodotto alla data del trattamento («AAAA-MM-GG»). */
export function avvisiProdotto(p, data) {
  const a = [];
  if (!p) return a;
  if (p.stato === "Revocato") a.push(`Prodotto revocato${p.revoca ? " dal " + itData(p.revoca) : ""}: controlla se è ancora nel periodo concesso per smaltire le scorte.`);
  else if (p.stato === "Sospeso") a.push("Autorizzazione sospesa: il prodotto non si può usare finché resta sospesa.");
  else if (p.stato === "Scaduto") a.push("Autorizzazione scaduta nella banca dati del Ministero: verifica prima di usarlo.");
  else if (p.scadenza && data && p.scadenza < data) a.push(`Autorizzazione scaduta il ${itData(p.scadenza)}: verifica la proroga o il periodo di tolleranza.`);
  return a;
}

/** «2027-03-12» → «12/03/2027». */
export function itData(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/* ---------- registro e impronte ---------- */

/* I campi che compongono una registrazione, nell'ordine dell'export. */
export const CAMPI = [
  ["data", "data"], ["ora", "ora_inizio"], ["uso", "tipo_uso"], ["prodotto.nome", "prodotto"],
  ["prodotto.registrazione", "n_registrazione"], ["dose", "dose"], ["unita", "unita_dose"],
  ["acqua", "volume_acqua_l_ha"], ["quantita", "quantita_totale"], ["misura", "unita_quantita"],
  ["luogo", "appezzamento"], ["riferimento", "riferimento_catastale_o_fascicolo"],
  ["superficie", "superficie_ha"], ["seme", "seme_kg"], ["coltura", "coltura"], ["eppo", "codice_eppo"],
  ["bbch", "bbch"], ["avversita", "avversita"], ["carenza", "carenza_giorni"], ["raccoltaDal", "raccolta_dal"],
  ["operatore", "operatore"], ["note", "note"]
];
const leggi = (o, k) => k.split(".").reduce((x, p) => (x == null ? x : x[p]), o);

/** Il contenuto di un trattamento che conta per l'impronta (ordine fisso, niente campi di servizio). */
export function contenuto(t) {
  return JSON.stringify(CAMPI.map(([k]) => leggi(t, k) ?? null));
}

export async function sha256(testo) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(testo));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/* La catena: ogni evento (registrazione, correzione, eliminazione) porta l'impronta del precedente.
   Se qualcuno modifica un trattamento senza passare dall'app, la catena non torna. */
const voce = (e) => JSON.stringify([e.tipo, e.id, e.t, e.dati ?? null, e.motivo ?? null]);

export async function aggiungiEvento(catena, e) {
  const prec = catena.length ? catena[catena.length - 1].h : "UTOPIA-QUADERNO";
  const nuovo = { ...e, h: await sha256(prec + "|" + voce(e)) };
  catena.push(nuovo);
  return nuovo;
}

/** true se la catena è integra e ogni trattamento registrato corrisponde all'ultimo evento che lo riguarda. */
export async function verificaCatena(catena, trattamenti = []) {
  let prec = "UTOPIA-QUADERNO";
  const ultimo = {};
  for (const e of catena) {
    if (e.h !== await sha256(prec + "|" + voce(e))) return false;
    prec = e.h;
    ultimo[e.id] = e;
  }
  for (const t of trattamenti) {
    if (t.stato !== "registrato") continue;
    const e = ultimo[t.id];
    if (!e || e.tipo === "eliminazione" || e.dati !== contenuto(t)) return false;
  }
  return true;
}

/* ---------- export ---------- */

const csvCampo = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;

/** CSV con separatore «;» (si apre in Excel italiano), una riga per trattamento registrato, in ordine di data. */
export function esportaCSV(trattamenti) {
  const righe = [CAMPI.map(([, n]) => n)];
  for (const t of ordina(trattamenti.filter((x) => x.stato === "registrato"))) {
    righe.push(CAMPI.map(([k]) => {
      const v = leggi(t, k);
      if (k === "uso") return (USI.find(([c]) => c === v) || [, v])[1];
      return v;
    }));
  }
  return "﻿" + righe.map((r) => r.map(csvCampo).join(";")).join("\r\n");
}

/** JSON leggibile da macchina, con i dati dell'azienda e la catena delle impronte. */
export function esportaJSON(db, adesso = new Date()) {
  return JSON.stringify({
    formato: FORMATO,
    norma: "Reg. (UE) 1107/2009 art. 67; Reg. di esecuzione (UE) 2023/564",
    generato: adesso.toISOString(),
    azienda: db.azienda || {},
    appezzamenti: db.appezzamenti || [],
    trattamenti: ordina((db.trattamenti || []).filter((x) => x.stato === "registrato")).map((t) => {
      const o = {};
      for (const [k, n] of CAMPI) { const v = leggi(t, k); if (v !== undefined && v !== "") o[n] = v; }
      o.id = t.id;
      o.registrato_il = t.registrato ? new Date(t.registrato).toISOString() : undefined;
      if (t.storia?.length) o.correzioni = t.storia.map((s) => ({ il: new Date(s.t).toISOString(), motivo: s.motivo }));
      return o;
    }),
    catena: db.catena || []
  }, null, 2);
}

/** Dal più recente al più vecchio, per data e ora. */
export function ordina(trattamenti) {
  return [...trattamenti].sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.ora || "").localeCompare(a.ora || "") || (b.creato || 0) - (a.creato || 0));
}

/** Legge un backup JSON del quaderno e restituisce i trattamenti e gli appezzamenti non ancora presenti. */
export function nuoviDaBackup(db, testo) {
  const dati = JSON.parse(testo);
  if (dati.formato !== FORMATO + ".backup" || !Array.isArray(dati.trattamenti)) throw new Error("formato");
  const noti = new Set((db.trattamenti || []).map((t) => t.id));
  const notiA = new Set((db.appezzamenti || []).map((a) => a.id));
  return {
    trattamenti: dati.trattamenti.filter((t) => t && t.id && !noti.has(t.id)),
    appezzamenti: (dati.appezzamenti || []).filter((a) => a && a.id && !notiA.has(a.id)),
    catena: Array.isArray(dati.catena) ? dati.catena : [],
    azienda: dati.azienda
  };
}

/* ---------- copia automatica fra dispositivi ---------- */

/** Ultimo momento in cui un trattamento è cambiato (registrazione, correzione o eliminazione). */
export const ultimaModifica = (t) => Math.max(t.creato || 0, t.registrato || 0, t.eliminato?.t || 0, ...(t.storia || []).map((s) => s.t || 0));

/**
 * Unisce nel quaderno locale l'archivio arrivato da un altro dispositivo.
 * Un telefono vuoto prende tutto, catena compresa. Altrimenti si aggiungono i trattamenti che mancano
 * e si accettano le correzioni più recenti; ogni cambiamento entra nella catena locale come «importazione»
 * (o «eliminazione»), così l'integrità del registro resta verificabile.
 */
export async function unisciRemoto(db, remoto, adesso = Date.now()) {
  if (!remoto || !Array.isArray(remoto.trattamenti)) throw new Error("formato");
  const pieni = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== "" && v != null));
  db.azienda = { ...pieni(remoto.azienda), ...pieni(db.azienda) };
  db.carenze = { ...(remoto.carenze || {}), ...(db.carenze || {}) };
  if (!db.recenti?.length) db.recenti = remoto.recenti || [];
  const notiA = new Set(db.appezzamenti.map((a) => a.id));
  const nuoviA = (remoto.appezzamenti || []).filter((a) => a?.id && !notiA.has(a.id));
  db.appezzamenti.push(...nuoviA);

  if (!db.trattamenti.length && !db.catena.length) {
    db.trattamenti = remoto.trattamenti.filter((t) => t?.id);
    db.catena = Array.isArray(remoto.catena) ? remoto.catena : [];
    return { nuovi: db.trattamenti.filter((t) => t.stato === "registrato").length, aggiornati: 0, appezzamenti: nuoviA.length };
  }

  const motivo = "copia automatica da un altro dispositivo";
  const posto = new Map(db.trattamenti.map((t, i) => [t.id, i]));
  let nuovi = 0, aggiornati = 0;
  for (const r of remoto.trattamenti) {
    if (!r?.id) continue;
    const i = posto.get(r.id);
    const l = i === undefined ? null : db.trattamenti[i];
    if (l && ultimaModifica(r) <= ultimaModifica(l)) continue;
    const cambia = !l || l.stato !== r.stato || contenuto(l) !== contenuto(r);
    if (l) db.trattamenti[i] = r; else { posto.set(r.id, db.trattamenti.length); db.trattamenti.push(r); }
    if (!cambia) continue;
    if (r.stato === "registrato") {
      await aggiungiEvento(db.catena, { tipo: "importazione", id: r.id, t: adesso, dati: contenuto(r), motivo });
      l ? aggiornati++ : nuovi++;
    } else if (l?.stato === "registrato") {
      await aggiungiEvento(db.catena, { tipo: "eliminazione", id: r.id, t: adesso, motivo: `${r.eliminato?.motivo || "eliminato"} (${motivo})` });
      aggiornati++;
    }
  }
  return { nuovi, aggiornati, appezzamenti: nuoviA.length };
}

/* ---------- storico: trattamenti degli anni passati da un file Excel/CSV ---------- */

/** Le colonne del modello da compilare (si apre in Excel). */
export const MODELLO_STORICO = [
  ["Data", "data"], ["Appezzamento", "luogo"], ["Superficie (ha)", "superficie"], ["Coltura", "coltura"],
  ["Prodotto", "prodotto.nome"], ["N. registrazione", "prodotto.registrazione"], ["Dose", "dose"], ["Unità", "unita"],
  ["Avversità", "avversita"], ["Giorni di carenza", "carenza"], ["Operatore", "operatore"], ["Note", "note"]
];
export function modelloStorico() {
  const righe = [MODELLO_STORICO.map(([n]) => n), ["12/04/2025", "Vigna sotto casa", "2,4", "Vite", "NOME DEL PRODOTTO", "012345", "2,5", "l/ha", "peronospora", "21", "", "esempio: cancella questa riga"]];
  return "﻿" + righe.map((r) => r.map(csvCampo).join(";")).join("\r\n");
}

const nm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/* Nomi di colonna riconosciuti: il modello, l'export dell'app e i modi più comuni dei registri. */
const SINONIMI = {
  data: ["data", "data trattamento", "giorno", "data intervento"],
  ora: ["ora", "ora inizio"],
  luogo: ["appezzamento", "luogo", "campo", "appezzamento o luogo", "corpo aziendale", "particella"],
  superficie: ["superficie", "superficie ha", "superficie trattata", "superficie trattata ha", "ettari", "ha"],
  coltura: ["coltura", "coltura trattata", "specie"],
  eppo: ["codice eppo", "eppo"],
  bbch: ["bbch", "fase", "fase fenologica"],
  "prodotto.nome": ["prodotto", "nome prodotto", "prodotto commerciale", "formulato", "fitosanitario"],
  "prodotto.registrazione": ["n registrazione", "numero registrazione", "registrazione", "n reg", "n registrazione ministero"],
  dose: ["dose", "dose impiegata", "dose ha"],
  unita: ["unita", "unita dose", "unita di misura", "um"],
  acqua: ["volume acqua l ha", "acqua", "volume acqua"],
  quantita: ["quantita", "quantita totale", "quantita impiegata"],
  avversita: ["avversita", "motivo", "parassita", "avversita motivo"],
  carenza: ["carenza", "giorni di carenza", "carenza giorni", "intervallo di sicurezza"],
  riferimento: ["riferimento catastale o fascicolo", "riferimento", "foglio particella", "catasto"],
  operatore: ["operatore", "eseguito da", "esecutore"],
  note: ["note", "annotazioni"]
};
const COLONNA = new Map(Object.entries(SINONIMI).flatMap(([k, l]) => l.map((n) => [n, k])));
for (const [k, n] of CAMPI) COLONNA.set(nm(n), k);

/** Separa le righe di un CSV (separatore ; , o tabulazione, virgolette alla Excel). */
export function righeCSV(testo) {
  const t = String(testo).replace(/^﻿/, "");
  const prima = t.split(/\r?\n/, 1)[0];
  const sep = [";", "\t", ","].map((s) => [s, prima.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const righe = []; let riga = [], campo = "", virg = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (virg) { if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else virg = false; } else campo += c; }
    else if (c === '"') virg = true;
    else if (c === sep) { riga.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; riga.push(campo); righe.push(riga); riga = []; campo = ""; }
    else campo += c;
  }
  if (campo || riga.length) { riga.push(campo); righe.push(riga); }
  return righe.filter((r) => r.some((x) => x.trim()));
}

/** «12/04/2025», «12-4-25», «2025-04-12» → «2025-04-12». "" se non è una data valida. */
export function dataISO(s) {
  const x = String(s || "").trim();
  let g, m, a;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(x);
  if (r) [, a, m, g] = r;
  else if ((r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(x))) [, g, m, a] = r;
  else return "";
  a = +a < 100 ? 2000 + +a : +a;
  const d = new Date(Date.UTC(a, +m - 1, +g));
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== +m - 1 || d.getUTCDate() !== +g) return "";
  return d.toISOString().slice(0, 10);
}
const unitaNota = (u) => {
  const x = nm(u).replace(/ /g, "");
  return Object.keys(UNITA).find((k) => k.replace(/ /g, "").replace("/", "") === x.replace("/", "")) || (x === "lha" ? "l/ha" : x === "kgha" ? "kg/ha" : "");
};
const impronta = (t) => [t.data, nm(t.luogo), nm(t.prodotto?.nome), t.prodotto?.registrazione || "", String(t.dose || "").replace(",", ".")].join("|");

/**
 * Legge un file di trattamenti passati. Restituisce i trattamenti pronti per il registro,
 * le righe scartate con il motivo e quelle già presenti (stessa data, luogo, prodotto e dose).
 */
export function leggiStorico(testo, esistenti = [], oggi = new Date().toISOString().slice(0, 10)) {
  const righe = righeCSV(testo);
  if (righe.length < 2) throw new Error("vuoto");
  const intest = righe[0].map((n) => COLONNA.get(nm(n)) || null);
  if (!intest.includes("data") || !(intest.includes("prodotto.nome") || intest.includes("prodotto.registrazione"))) throw new Error("colonne");
  const noti = new Set(esistenti.filter((t) => t.stato === "registrato").map(impronta));
  const trattamenti = [], scartate = [];
  let doppi = 0;
  righe.slice(1).forEach((r, i) => {
    const t = { uso: "campo", prodotto: { nome: "", registrazione: "" } };
    intest.forEach((k, j) => {
      const v = (r[j] ?? "").trim();
      if (!k || !v) return;
      if (k.startsWith("prodotto.")) t.prodotto[k.slice(9)] = v; else t[k] = v;
    });
    const n = i + 2;
    if (/esempio/i.test(t.note || "")) return;
    const d = dataISO(t.data);
    if (!d) return scartate.push({ riga: n, motivo: `data non valida («${t.data || "vuota"}»)` });
    if (d > oggi) return scartate.push({ riga: n, motivo: "data nel futuro" });
    if (!t.prodotto.nome && !t.prodotto.registrazione) return scartate.push({ riga: n, motivo: "manca il prodotto" });
    t.data = d;
    const uso = USI.find(([k, n]) => nm(k) === nm(t.uso) || nm(n) === nm(t.uso));
    t.uso = uso ? uso[0] : "campo";
    if (t.unita) t.unita = unitaNota(t.unita) || t.unita;
    else if (t.dose) t.unita = "l/ha";
    const c = COLTURE.find(([nome]) => nm(nome) === nm(t.coltura));
    if (c && !t.eppo) t.eppo = c[1];
    if (!t.quantita) { const q = quantitaTotale(t); if (q) { t.quantita = q.quantita; t.misura = q.misura; } }
    if (t.carenza) t.raccoltaDal = dataMinimaRaccolta(d, t.carenza);
    t.prodotto.nome = t.prodotto.nome.toUpperCase();
    t.luogo = t.luogo || "";
    const imp = impronta(t);
    if (noti.has(imp)) { doppi++; return; }
    noti.add(imp);
    trattamenti.push(t);
  });
  return { trattamenti, scartate, doppi };
}
