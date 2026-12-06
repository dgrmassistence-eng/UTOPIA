/* UTOPIA · Augia (assistente rifiuti RENTRI) — regole e calcoli, senza dipendenze (usati dall'app e dai test).

   Norme di riferimento (verificate a dicembre 2026):
   - D.Lgs. 152/2006, art. 190: chi tiene il registro cronologico di carico e scarico e i tempi delle annotazioni
     (produttori: entro 10 giorni lavorativi dalla produzione e dallo scarico); esoneri del comma 5.
   - D.Lgs. 152/2006, art. 185-bis: deposito temporaneo (avvio almeno ogni 3 mesi, oppure al raggiungimento di
     30 m³ di cui al massimo 10 m³ pericolosi, e comunque entro un anno).
   - D.M. 4 aprile 2023, n. 59 (regolamento RENTRI) e D.D. 31 luglio 2026, n. 210: modello e istruzioni del registro.
   - D.L. 200/2025 conv. L. 26/2026: FIR solo digitale per gli iscritti dal 16 settembre 2026.
   - Elenco europeo dei rifiuti: Decisione 2000/532/CE come sostituita dalla 2014/955/UE e modificata dalla
     Decisione delegata (UE) 2025/934 (batterie).
   Questo modulo aiuta a preparare i dati: il registro ufficiale resta quello vidimato su RENTRI. */

export const FORMATO = "utopia.rifiuti.v1";

/* Tabella 3 delle istruzioni: stato fisico. */
export const STATI = [["S", "Solido"], ["SP", "In polvere o pulverulento"], ["FP", "Fangoso"], ["VS", "Vischioso sciropposo"], ["L", "Liquido"]];

/* Tabella 2: caratteristiche di pericolo. */
export const HP = [
  ["HP1", "Esplosivo"], ["HP2", "Comburente"], ["HP3", "Infiammabile"], ["HP4", "Irritante (pelle e occhi)"],
  ["HP5", "Tossicità specifica per organi bersaglio o in caso di aspirazione"], ["HP6", "Tossicità acuta"],
  ["HP7", "Cancerogeno"], ["HP8", "Corrosivo"], ["HP9", "Infettivo"], ["HP10", "Tossico per la riproduzione"],
  ["HP11", "Mutageno"], ["HP12", "Libera gas a tossicità acuta"], ["HP13", "Sensibilizzante"], ["HP14", "Ecotossico"],
  ["HP15", "Può manifestare in seguito una delle caratteristiche precedenti"]
];

/* Tabella 8: provenienza del rifiuto (art. 184 D.Lgs. 152/2006). Le voci più usate dalle imprese. */
export const PROVENIENZE = [
  ["8", "Attività agricole, agro-industriali, silvicoltura e pesca"],
  ["9", "Costruzione e demolizione, scavo"],
  ["10", "Lavorazioni industriali"],
  ["11", "Lavorazioni artigianali"],
  ["12", "Attività commerciali"],
  ["13", "Attività di servizio"],
  ["14", "Trattamento di rifiuti, acque, fumi, fosse settiche e fognature"],
  ["15", "Attività sanitarie"],
  ["16", "Veicoli fuori uso"],
  ["2", "Rifiuti simili ai domestici, da altre attività (urbani)"]
];

/* Tabelle 4 e 5: destinazione. Le più comuni per chi produce rifiuti. */
export const DESTINAZIONI = [
  ["R13", "Messa in riserva (prima del recupero)"], ["R3", "Riciclo di sostanze organiche (carta, plastica, legno)"],
  ["R4", "Riciclo di metalli"], ["R5", "Riciclo di altre sostanze inorganiche (inerti, vetro)"], ["R9", "Rigenerazione degli oli"],
  ["R1", "Recupero di energia"], ["R12", "Scambio per il recupero"],
  ["D15", "Deposito preliminare (prima dello smaltimento)"], ["D13", "Raggruppamento preliminare"], ["D14", "Ricondizionamento preliminare"],
  ["D9", "Trattamento fisico-chimico"], ["D8", "Trattamento biologico"], ["D10", "Incenerimento"], ["D1", "Discarica"]
];

/* ---------- ricerca del codice EER descrivendo il rifiuto a parole ---------- */

/* Parole di tutti i giorni → codici EER possibili. Il primo codice è il più probabile; i pericolosi hanno l'asterisco
   nell'elenco ufficiale. Lo stato fisico è quello tipico, da controllare. */
export const SUGGERIMENTI = [
  { parole: "stracci sporchi olio panni assorbenti segatura sporca carta assorbente guanti sporchi tute sporche filtri aria", codici: ["15 02 02", "15 02 03"], stato: "S" },
  { parole: "olio motore olio esausto olio usato olio idraulico olio cambio lubrificante", codici: ["13 02 05", "13 02 08", "13 01 10"], stato: "L" },
  { parole: "filtri olio filtro olio", codici: ["16 01 07"], stato: "S" },
  { parole: "batterie auto accumulatori piombo batteria camion", codici: ["16 06 01"], stato: "S" },
  { parole: "pile batterie litio batterie telefono batterie portatili", codici: ["16 06 07", "16 06 04", "16 06 13", "20 01 34"], stato: "S" },
  { parole: "cartone scatole imballaggi carta cartoni", codici: ["15 01 01"], stato: "S" },
  { parole: "plastica imballaggi film nylon cellophane polistirolo reggette", codici: ["15 01 02"], stato: "S" },
  { parole: "pallet bancali legno imballaggi cassette legno", codici: ["15 01 03"], stato: "S" },
  { parole: "lattine barattoli metallo imballaggi metallici", codici: ["15 01 04"], stato: "S" },
  { parole: "imballaggi misti", codici: ["15 01 06"], stato: "S" },
  { parole: "vetro bottiglie vasetti imballaggi vetro", codici: ["15 01 07"], stato: "S" },
  { parole: "fusti sporchi latte vernice vuote contenitori sporchi taniche contenitori fitofarmaci vuoti secchi sporchi", codici: ["15 01 10"], stato: "S" },
  { parole: "bombolette spray aerosol", codici: ["15 01 11"], stato: "S" },
  { parole: "toner cartucce stampante", codici: ["08 03 18", "08 03 17"], stato: "S" },
  { parole: "inchiostro inchiostri", codici: ["08 03 13", "08 03 12"], stato: "L" },
  { parole: "neon lampade fluorescenti tubi neon lampadine basso consumo", codici: ["20 01 21", "16 02 13"], stato: "S" },
  { parole: "computer pc monitor stampanti elettronica raee apparecchi elettrici elettrodomestici", codici: ["16 02 14", "16 02 13", "16 02 16"], stato: "S" },
  { parole: "frigoriferi condizionatori apparecchi gas refrigerante", codici: ["16 02 11", "20 01 23"], stato: "S" },
  { parole: "pneumatici gomme copertoni", codici: ["16 01 03"], stato: "S" },
  { parole: "liquido refrigerante antigelo liquido radiatore", codici: ["16 01 14", "16 01 15"], stato: "L" },
  { parole: "liquido freni", codici: ["16 01 13"], stato: "L" },
  { parole: "pastiglie freni ganasce", codici: ["16 01 12", "16 01 11"], stato: "S" },
  { parole: "paraurti plastica auto componenti plastica veicoli", codici: ["16 01 19"], stato: "S" },
  { parole: "vetro auto parabrezza", codici: ["16 01 20"], stato: "S" },
  { parole: "auto rottamata veicolo fuori uso", codici: ["16 01 04", "16 01 06"], stato: "S" },
  { parole: "macerie calcinacci cemento calcestruzzo demolizione", codici: ["17 09 04", "17 01 01", "17 01 07"], stato: "S" },
  { parole: "mattoni piastrelle ceramica sanitari", codici: ["17 01 02", "17 01 03", "17 01 07"], stato: "S" },
  { parole: "terra rocce scavo terreno", codici: ["17 05 04", "17 05 03"], stato: "S" },
  { parole: "ferro acciaio rottami ferrosi tondino", codici: ["17 04 05", "12 01 01", "19 12 02"], stato: "S" },
  { parole: "rame ottone bronzo", codici: ["17 04 01"], stato: "S" },
  { parole: "alluminio", codici: ["17 04 02", "12 01 03"], stato: "S" },
  { parole: "metalli misti rottami misti", codici: ["17 04 07"], stato: "S" },
  { parole: "cavi elettrici fili rame", codici: ["17 04 11", "17 04 10"], stato: "S" },
  { parole: "cartongesso gesso", codici: ["17 08 02"], stato: "S" },
  { parole: "guaina bituminosa catrame asfalto", codici: ["17 03 02", "17 03 01"], stato: "S" },
  { parole: "amianto eternit fibrocemento", codici: ["17 06 05", "17 06 01"], stato: "S" },
  { parole: "lana di vetro lana di roccia isolanti polistirene isolante", codici: ["17 06 04", "17 06 03"], stato: "S" },
  { parole: "legno cantiere legno demolizione", codici: ["17 02 01"], stato: "S" },
  { parole: "plastica cantiere tubi pvc", codici: ["17 02 03"], stato: "S" },
  { parole: "vetro cantiere finestre", codici: ["17 02 02"], stato: "S" },
  { parole: "rifiuti misti cantiere", codici: ["17 09 04", "17 09 03"], stato: "S" },
  { parole: "vernici pitture smalti", codici: ["08 01 11", "08 01 12"], stato: "VS" },
  { parole: "fanghi verniciatura morchie vernice", codici: ["08 01 13", "08 01 14"], stato: "FP" },
  { parole: "solventi diluente acquaragia", codici: ["14 06 03", "08 01 11"], stato: "L" },
  { parole: "colla colle adesivi sigillanti silicone", codici: ["08 04 10", "08 04 09"], stato: "VS" },
  { parole: "trucioli segatura legno scarti falegnameria", codici: ["03 01 05", "03 01 04"], stato: "S" },
  { parole: "limatura trucioli ferro tornitura", codici: ["12 01 01", "12 01 02"], stato: "S" },
  { parole: "limatura trucioli alluminio ottone rame", codici: ["12 01 03", "12 01 04"], stato: "S" },
  { parole: "emulsioni oleose lavorazione metalli lubrorefrigerante", codici: ["12 01 09", "12 01 07"], stato: "L" },
  { parole: "olio frittura olio cucina olio vegetale grassi", codici: ["20 01 25"], stato: "L" },
  { parole: "scarti cucina umido organico avanzi", codici: ["20 01 08", "02 02 03"], stato: "S" },
  { parole: "aghi siringhe taglienti rifiuti sanitari infetti", codici: ["18 01 03"], stato: "S" },
  { parole: "farmaci scaduti medicinali", codici: ["18 01 09", "20 01 32"], stato: "S" },
  { parole: "teli plastica agricola film serra pacciamatura", codici: ["02 01 04"], stato: "S" },
  { parole: "fitofarmaci scaduti agrochimici", codici: ["02 01 08", "02 01 09"], stato: "S" },
  { parole: "fanghi fosse settiche bottino", codici: ["20 03 04"], stato: "FP" },
  { parole: "acqua oleosa separatore disoleatore", codici: ["13 05 07", "13 05 02"], stato: "L" },
  { parole: "rifiuti ufficio carta ufficio", codici: ["20 01 01"], stato: "S" },
  { parole: "indifferenziato rifiuti misti secco", codici: ["20 03 01"], stato: "S" },
  { parole: "sfalci potature verde", codici: ["20 02 01", "02 01 03"], stato: "S" },
  { parole: "tessuti stoffa scarti tessili", codici: ["04 02 22", "20 01 11"], stato: "S" },
  { parole: "tinture capelli prodotti parrucchiere", codici: ["15 01 10", "07 06 99"], stato: "S" },
  { parole: "carta fotografica liquidi fotografici", codici: ["09 01 07", "09 01 01"], stato: "L" }
];

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9*]+/g, " ").trim();
const VUOTE = new Set(["di", "da", "del", "della", "dei", "delle", "e", "o", "con", "per", "il", "lo", "la", "i", "gli", "le", "un", "una", "in", "a", "al", "allo", "alla", "sporco", "sporchi", "sporca", "sporche"]);
/* Radice grezza: «stracci» e «straccio», «pile» e «pila» si trovano a vicenda. */
const radice = (p) => (p.length > 4 ? p.slice(0, -1) : p);
const parole = (s) => norm(s).split(" ").filter((p) => p && !VUOTE.has(p)).map(radice);

/** Mappa codice → [codice, descrizione, pericoloso] dall'elenco EER. */
export function indice(voci) {
  return new Map(voci.map((v) => [v[0], v]));
}

/** Formato standard del codice: «150202» o «15.02.02*» → «15 02 02». */
export function normalizzaCodice(s) {
  const c = String(s ?? "").replace(/\D/g, "");
  return c.length === 6 ? `${c.slice(0, 2)} ${c.slice(2, 4)} ${c.slice(4)}` : "";
}

/**
 * Cerca il codice EER: prima i suggerimenti a parole, poi il testo dell'elenco ufficiale, poi il numero.
 * @returns {{codice:string, descrizione:string, pericoloso:boolean, stato?:string, perche:string}[]}
 */
export function cercaEER(voci, testo, max = 12) {
  const q = parole(testo);
  const idx = indice(voci);
  const out = new Map();
  const aggiungi = (codice, punti, perche, stato) => {
    const v = idx.get(codice); if (!v || codice.length !== 8) return;
    const prima = out.get(codice);
    if (!prima || prima.punti < punti) out.set(codice, { codice, descrizione: v[1], pericoloso: v[2], stato: stato || prima?.stato, perche, punti });
  };
  const numero = normalizzaCodice(testo);
  if (numero) aggiungi(numero, 1000, "codice");
  const cifre = String(testo).replace(/\D/g, "");
  const soloNumero = /^[\d\s.*-]+$/.test(String(testo).trim());
  if (cifre.length >= 2 && cifre.length < 6 && soloNumero)
    for (const v of voci) if (v[0].replace(/ /g, "").startsWith(cifre)) aggiungi(v[0], 500, "codice");
  if (!q.length || soloNumero) return [...out.values()].sort((a, b) => a.codice.localeCompare(b.codice)).slice(0, max).map(({ punti, ...r }) => r);
  for (const s of SUGGERIMENTI) {
    const ps = new Set(parole(s.parole));
    const presi = q.filter((p) => ps.has(p)).length;
    if (!presi) continue;
    s.codici.forEach((c, i) => aggiungi(c, 300 + presi * 50 - i * 5, "parole", s.stato));
  }
  for (const v of voci) {
    if (v[0].length !== 8) continue;
    const d = new Set(parole(v[1]));
    const presi = q.filter((p) => d.has(p) || [...d].some((x) => x.startsWith(p) && p.length >= 4)).length;
    if (presi === q.length) aggiungi(v[0], 100 + presi * 10 - v[1].length / 100, "elenco");
    else if (presi && q.length > 1 && presi >= q.length - 1) aggiungi(v[0], 50 + presi * 10, "elenco");
  }
  return [...out.values()].sort((a, b) => b.punti - a.punti || a.codice.localeCompare(b.codice)).slice(0, max).map(({ punti, ...r }) => r);
}

/** Voce «a specchio»: lo stesso rifiuto ha un codice pericoloso e uno no, e la scelta dipende dalla composizione. */
export function voceSpecchio(voci, codice) {
  const v = indice(voci).get(codice); if (!v) return null;
  const rif = /divers[oaie] da quell[oaie] di cui alla voce (\d{2} \d{2} \d{2})/.exec(v[1]);
  if (rif && !v[2]) return rif[1];
  if (v[2]) {
    const gemello = voci.find((x) => !x[2] && x[0].length === 8 && new RegExp("divers[oaie] da quell[oaie] di cui alla voce " + codice + "\\b").test(x[1]));
    if (gemello) return gemello[0];
  }
  return null;
}

/** Capitolo e sottocapitolo di un codice, per capire da dove viene. */
export function capitolo(voci, codice) {
  const idx = indice(voci);
  return [idx.get(codice.slice(0, 2))?.[1] || "", idx.get(codice.slice(0, 5))?.[1] || ""];
}

/* ---------- giorni lavorativi e scadenze ---------- */

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daIso = (s) => { const [a, m, g] = s.split("-").map(Number); return new Date(a, m - 1, g, 12); };

/** Pasqua (gregoriana), per il lunedì dell'Angelo. */
export function pasqua(anno) {
  const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anno, mese - 1, giorno, 12);
}

/** Festività nazionali italiane (il santo patrono locale non è compreso). Dal 2026 anche il 4 ottobre (L. 151/2025). */
export function festivi(anno) {
  const f = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"].map((g) => `${anno}-${g}`);
  if (anno >= 2026) f.push(`${anno}-10-04`);
  const lun = pasqua(anno); lun.setDate(lun.getDate() + 1);
  f.push(iso(lun));
  return new Set(f);
}

export function lavorativo(d) {
  const g = d.getDay();
  return g !== 0 && g !== 6 && !festivi(d.getFullYear()).has(iso(d));
}

/** Data ISO + n giorni lavorativi (il giorno di partenza non conta). */
export function piuGiorniLavorativi(dataIso, n) {
  const d = daIso(dataIso);
  let fatti = 0;
  while (fatti < n) { d.setDate(d.getDate() + 1); if (lavorativo(d)) fatti++; }
  return iso(d);
}

/** Entro quando annotare sul registro (art. 190, c. 3, lett. a): 10 giorni lavorativi dalla produzione o dallo scarico. */
export const scadenzaAnnotazione = (dataIso) => piuGiorniLavorativi(dataIso, 10);

/** Giorni di calendario tra due date ISO (b − a). */
export function giorniTra(a, b) {
  return Math.round((daIso(b) - daIso(a)) / 86400000);
}

export function piuMesi(dataIso, mesi) {
  const d = daIso(dataIso); const g = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + mesi);
  d.setDate(Math.min(g, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return iso(d);
}

/* ---------- registro: numerazione, giacenze, deposito temporaneo ---------- */

/** Prossimo numero progressivo dell'anno (campo 1 del registro: numerazione su base annua). */
export function prossimoNumero(movimenti, anno) {
  const nums = movimenti.filter((m) => m.anno === anno).map((m) => m.numero); // anche gli annullati: il numero resta occupato
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

/**
 * Giacenza per rifiuto: quantità caricata meno scaricata, e data del carico più vecchio non ancora scaricato.
 * Gli scarichi consumano i carichi in ordine di data.
 */
export function giacenze(movimenti) {
  const per = {};
  const ordinati = [...movimenti].filter((m) => !m.annullato).sort((a, b) => a.data.localeCompare(b.data) || a.numero - b.numero);
  for (const m of ordinati) {
    const g = per[m.rifiuto] || (per[m.rifiuto] = { quantita: 0, aperti: [] });
    const q = Number(m.quantita) || 0;
    if (m.tipo === "carico") { g.quantita += q; g.aperti.push({ data: m.data, resto: q }); }
    else {
      g.quantita -= q;
      let da = q;
      while (da > 1e-9 && g.aperti.length) {
        const c = g.aperti[0];
        const usa = Math.min(c.resto, da);
        c.resto -= usa; da -= usa;
        if (c.resto <= 1e-9) g.aperti.shift();
      }
    }
  }
  const out = {};
  for (const [k, g] of Object.entries(per)) out[k] = { quantita: Math.round(Math.max(0, g.quantita) * 1000) / 1000, dal: g.aperti[0]?.data || "" };
  return out;
}

/** Carichi di un rifiuto non ancora usciti del tutto, in ordine (per il campo 5 «Riferimento operazione» dello scarico). */
export function carichiAperti(movimenti, rifiuto) {
  const aperti = [];
  const ordinati = movimenti.filter((m) => m.rifiuto === rifiuto && !m.annullato).sort((a, b) => a.data.localeCompare(b.data) || a.anno - b.anno || a.numero - b.numero);
  for (const m of ordinati) {
    const q = Number(m.quantita) || 0;
    if (m.tipo === "carico") aperti.push({ numero: m.numero, anno: m.anno, data: m.data, resto: q });
    else {
      let da = q;
      while (da > 1e-9 && aperti.length) {
        const c = aperti[0]; const usa = Math.min(c.resto, da);
        c.resto -= usa; da -= usa;
        if (c.resto <= 1e-9) aperti.shift();
      }
    }
  }
  return aperti.map((c) => ({ ...c, resto: Math.round(c.resto * 1000) / 1000 }));
}

/**
 * Deposito temporaneo (art. 185-bis): con il criterio temporale si avvia almeno ogni tre mesi;
 * con il criterio quantitativo entro 30 m³ (10 pericolosi) e comunque entro un anno.
 */
export function scadenzaDeposito(dal, criterio = "temporale") {
  if (!dal) return "";
  return criterio === "quantitativo" ? piuMesi(dal, 12) : piuMesi(dal, 3);
}

/* ---------- chi è obbligato ---------- */

/**
 * Prima indicazione su registro e iscrizione RENTRI. Restituisce esito e motivi, in parole semplici.
 * @param {object} p
 * @param {"agricola"|"industriale"|"artigianale"|"commerciale"|"servizi"|"edilizia"|"rifiuti"|"sanitaria"} p.attivita
 * @param {number} p.dipendenti
 * @param {boolean} p.pericolosi   produce rifiuti pericolosi
 * @param {boolean} [p.trasporta]  trasporta rifiuti di terzi o gestisce impianti
 * @param {boolean} [p.agricoloPiccolo]  impresa agricola con volume d'affari annuo fino a 8.000 €
 */
export function obblighi(p) {
  const motivi = [];
  let registro = false;
  if (p.trasporta || p.attivita === "rifiuti") { registro = true; motivi.push("Chi raccoglie, trasporta, recupera o smaltisce rifiuti per lavoro tiene sempre il registro."); }
  else if (p.attivita === "agricola" && p.agricoloPiccolo) { motivi.push("Le imprese agricole con volume d'affari fino a 8.000 € l'anno sono esonerate dal registro (art. 190, c. 5)."); }
  else if (p.pericolosi) {
    registro = true;
    motivi.push("Chi produce rifiuti pericolosi tiene il registro, qualunque sia il numero di dipendenti.");
    if (p.attivita === "agricola") motivi.push("Le imprese agricole possono sostituirlo conservando per tre anni i formulari o i documenti del circuito di raccolta (art. 190, c. 6).");
  } else if ((p.attivita === "industriale" || p.attivita === "artigianale") && p.dipendenti > 10) {
    registro = true; motivi.push("Rifiuti non pericolosi da lavorazioni industriali o artigianali con più di 10 dipendenti: registro obbligatorio.");
  } else {
    motivi.push(p.attivita === "industriale" || p.attivita === "artigianale"
      ? "Con al massimo 10 dipendenti, per i soli rifiuti non pericolosi non c'è obbligo di registro (art. 190, c. 5)."
      : "Per i soli rifiuti non pericolosi da attività commerciali, di servizio, edili o agricole non c'è obbligo di registro.");
  }
  const iscrizione = registro && !(p.attivita === "agricola" && !p.trasporta);
  let scadenza = "";
  if (iscrizione) {
    scadenza = p.dipendenti > 50 ? "2025-02-13" : p.dipendenti > 10 ? "2025-08-14" : "2026-02-13";
    motivi.push(`L'iscrizione al RENTRI per la tua fascia andava fatta entro il ${scadenza.split("-").reverse().join("/")}. Se non l'hai fatta, falla subito sul portale RENTRI (con SPID, CIE o CNS).`);
  } else if (registro && p.attivita === "agricola") {
    motivi.push("Per le imprese agricole l'iscrizione al RENTRI è volontaria se usano i circuiti organizzati di raccolta: verifica con la tua associazione.");
  }
  return { registro, iscrizione, scadenza, motivi };
}

/* ---------- cosa scrivere su RENTRI ---------- */

/**
 * I campi del modello di registro (D.M. 59/2023, istruzioni D.D. 210/2026) per un movimento del produttore.
 * @returns {[string, string][]} coppie [campo, valore]
 */
export function campiRegistro(m, r) {
  const c = [
    ["Campo 1 · Registrazione n.", `${m.numero}/${m.anno}`],
    ["Campo 2 · Del", m.dataRegistrazione ? itData(m.dataRegistrazione) : `il giorno in cui la scrivi su RENTRI (entro il ${itData(scadenzaAnnotazione(m.data))})`]
  ];
  if (m.tipo === "carico") c.push(["Campo 3 · Carico", m.fuoriSede ? "RE (prodotto fuori dall'unità locale)" : "DT (prodotto o detenuto nell'unità locale)"]);
  else {
    c.push(["Campo 4 · Scarico", "aT (a terzi)"]);
    c.push(["Campo 5 · Riferimento operazione", m.riferimenti || "numeri dei carichi che esci"]);
  }
  c.push(["Campo 8 · Codice EER", r.codice + (r.pericoloso ? "*" : "")]);
  c.push(["Campo 9 · Provenienza", (PROVENIENZE.find(([k]) => k === r.provenienza) || [r.provenienza, ""]).join(" – ")]);
  if (r.codice?.endsWith("99") || r.descrizione) c.push(["Campo 10 · Descrizione", r.descrizione || "obbligatoria per i codici che finiscono in 99"]);
  if (r.pericoloso) c.push(["Campo 11 · Caratteristiche di pericolo", (r.hp || []).join(", ") || "da indicare (scheda di sicurezza o analisi)"]);
  c.push(["Campo 12 · Stato fisico", (STATI.find(([k]) => k === r.stato) || [r.stato, ""]).join(" – ")]);
  c.push(["Campo 13 · Quantità", String(m.quantita).replace(".", ",")]);
  c.push(["Campo 14 · Unità di misura", r.unita || "kg"]);
  if (m.tipo === "scarico") {
    c.push(["Campo 15 · Destinato a", m.destinazione || r.destinazione || "operazione R o D dell'impianto"]);
    if (m.fir) c.push(["Campo 22 · Numero formulario", m.fir]);
    if (m.dataTrasporto) c.push(["Campo 23 · Data inizio trasporto", itData(m.dataTrasporto)]);
  }
  return c;
}

export function itData(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/* ---------- export ---------- */
const csvCampo = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;

/** CSV del registro preparato, un movimento per riga (separatore «;»). */
export function esportaCSV(movimenti, rifiuti) {
  const per = Object.fromEntries(rifiuti.map((r) => [r.id, r]));
  const righe = [["numero", "anno", "data", "tipo", "causale", "codice_eer", "pericoloso", "descrizione", "provenienza", "hp", "stato_fisico", "quantita", "unita", "destinazione", "riferimento_carichi", "fir", "data_trasporto", "trasportatore", "impianto", "annotato_su_rentri", "annullato"]];
  for (const m of [...movimenti].sort((a, b) => a.anno - b.anno || a.numero - b.numero)) {
    const r = per[m.rifiuto] || {};
    righe.push([m.numero, m.anno, m.data, m.tipo, m.tipo === "carico" ? (m.fuoriSede ? "RE" : "DT") : "aT", r.codice, r.pericoloso ? "si" : "no", r.descrizione || r.nome, r.provenienza, (r.hp || []).join(" "), r.stato, m.quantita, r.unita, m.destinazione || "", m.riferimenti || "", m.fir || "", m.dataTrasporto || "", m.trasportatore || "", m.impianto || "", m.annotato ? "si" : "no", m.annullato ? "si" : "no"]);
  }
  return "﻿" + righe.map((r) => r.map(csvCampo).join(";")).join("\r\n");
}

/* ---------- copia automatica fra dispositivi ---------- */

/** Unisce rifiuti e movimenti arrivati da un altro dispositivo, senza doppioni (stesso codice interno). */
export function unisciRemoto(db, remoto) {
  if (!remoto || !Array.isArray(remoto.movimenti) || !Array.isArray(remoto.rifiuti)) throw new Error("formato");
  const conta = { rifiuti: 0, movimenti: 0 };
  for (const k of ["rifiuti", "movimenti"]) {
    const posto = new Map(db[k].map((x, i) => [x.id, i]));
    for (const r of remoto[k]) {
      if (!r?.id) continue;
      const i = posto.get(r.id);
      if (i === undefined) { db[k].push(r); posto.set(r.id, db[k].length - 1); conta[k]++; }
      else if (k === "movimenti") {
        const l = db[k][i], agg = {};
        if (r.annotato && !l.annotato) agg.annotato = r.annotato;
        if (r.annullato && !l.annullato) agg.annullato = r.annullato;
        if (Object.keys(agg).length) { db[k][i] = { ...l, ...agg }; conta[k]++; }
      }
    }
  }
  const pieni = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== "" && v != null));
  db.profilo = { ...db.profilo, ...pieni(remoto.profilo), ...pieni(db.profilo) };
  return conta;
}

/** Numeri usati da più movimenti validi nello stesso anno (può succedere con due telefoni senza rete). */
export function numeriDoppi(movimenti) {
  const visti = new Map();
  for (const m of movimenti) if (!m.annullato) { const k = `${m.numero}/${m.anno}`; visti.set(k, (visti.get(k) || 0) + 1); }
  return [...visti].filter(([, n]) => n > 1).map(([k]) => k);
}
