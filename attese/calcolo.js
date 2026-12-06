/* UTOPIA · Mora (cronometro attese) — il calcolo dell'indennizzo, senza dipendenze.

   Norma: art. 6-bis del D.Lgs. 286/2005, come modificato dall'art. 4 del D.L. 73/2025 (L. 105/2025),
   e nota del Ministero delle infrastrutture e dei trasporti del 4 novembre 2025.
   - Franchigia di 90 minuti per l'attesa al carico o allo scarico, dall'arrivo del vettore.
   - Oltre la franchigia: 100 € per ogni ora o frazione di ora (importo rivalutato ogni anno con l'indice Istat FOI).
   - Il tempo delle operazioni non rientra nella franchigia; se si superano i tempi pattuiti per le operazioni,
     100 € per ogni ora o frazione, senza altra franchigia.
   Ipotesi interpretativa, da far validare: se il camion arriva prima dell'appuntamento, l'attesa conta
   dall'orario di appuntamento. I minuti si contano interi (i secondi non fanno scattare un'ora in più). */

export const FRANCHIGIA_MIN = 90;
export const TARIFFA_EURO = 100;

const MINUTO = 60000;
const minuti = (da, a) => Math.max(0, Math.floor((a - da) / MINUTO));
const oreOFrazione = (min) => (min > 0 ? Math.ceil(min / 60) : 0);

/**
 * @param {object} v
 * @param {number} v.arrivo           ms, timbro «Arrivato» (obbligatorio per contare)
 * @param {number} [v.inizio]         ms, timbro «Inizio operazioni»
 * @param {number} [v.fine]           ms, timbro «Fine operazioni»
 * @param {number} [v.appuntamento]   ms, orario concordato (facoltativo)
 * @param {number} [v.pattuitiMin]    minuti pattuiti per le operazioni (facoltativo)
 * @param {number} [v.ora]            ms, adesso (per i conteggi ancora aperti)
 * @param {number} [v.tariffa]        € per ora o frazione
 * @param {number} [v.franchigia]     minuti di franchigia
 */
export function calcola(v) {
  const tariffa = v.tariffa ?? TARIFFA_EURO;
  const franchigia = v.franchigia ?? FRANCHIGIA_MIN;
  const ora = v.ora ?? Date.now();
  const vuoto = { attesaMin: 0, oltreMin: 0, oreAttesa: 0, operazioniMin: 0, oltreOperazioniMin: 0, oreOperazioni: 0, importo: 0, daAppuntamento: false, chiusa: false };
  if (!v.arrivo) return vuoto;

  const daAppuntamento = Boolean(v.appuntamento && v.appuntamento > v.arrivo);
  const partenza = daAppuntamento ? v.appuntamento : v.arrivo;
  const fineAttesa = v.inizio ?? ora;
  const attesaMin = minuti(partenza, fineAttesa);
  const oltreMin = Math.max(0, attesaMin - franchigia);
  const oreAttesa = oreOFrazione(oltreMin);

  let operazioniMin = 0, oltreOperazioniMin = 0, oreOperazioni = 0;
  if (v.inizio) {
    operazioniMin = minuti(v.inizio, v.fine ?? ora);
    if (v.pattuitiMin > 0) {
      oltreOperazioniMin = Math.max(0, operazioniMin - v.pattuitiMin);
      oreOperazioni = oreOFrazione(oltreOperazioniMin);
    }
  }

  return {
    attesaMin, oltreMin, oreAttesa,
    operazioniMin, oltreOperazioniMin, oreOperazioni,
    importo: (oreAttesa + oreOperazioni) * tariffa,
    daAppuntamento,
    chiusa: Boolean(v.inizio)
  };
}

/** «HH:MM» nel giorno di un istante dato → ms. Se l'orario è prima dell'istante di oltre 12 ore, è il giorno dopo. */
export function orarioNelGiorno(hhmm, riferimento) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return undefined;
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(riferimento);
  d.setHours(h, m, 0, 0);
  if (riferimento - d.getTime() > 12 * 3600000) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** 125 → «2 h 05 min»; 35 → «35 min». */
export function durata(min) {
  min = Math.max(0, Math.floor(min));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${m} min`;
}

/* ---------- copia automatica fra dispositivi ---------- */

/** Un viaggio «vale di più» se ha più eventi nella sua catena (timbri e correzioni). */
const peso = (v) => (v?.catena?.length || 0) * 1e13 + Math.max(0, ...Object.values(v?.timbri || {}).map((t) => t?.t || 0));

/** Unisce i viaggi arrivati da un altro dispositivo: aggiunge quelli nuovi, tiene la versione con più timbri. */
export function unisciViaggi(db, remoto) {
  if (!remoto || !Array.isArray(remoto.viaggi)) throw new Error("formato");
  const posto = new Map(db.viaggi.map((v, i) => [v.id, i]));
  let nuovi = 0, aggiornati = 0;
  for (const r of remoto.viaggi) {
    if (!r?.id || !r.timbri || !Array.isArray(r.catena)) continue;
    const i = posto.get(r.id);
    if (i === undefined) { db.viaggi.push(r); posto.set(r.id, db.viaggi.length - 1); nuovi++; }
    else if (peso(r) > peso(db.viaggi[i])) { db.viaggi[i] = r; aggiornati++; }
  }
  db.viaggi.sort((a, b) => (b.creato || 0) - (a.creato || 0));
  const pieni = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== "" && v != null));
  db.profilo = { ...pieni(remoto.profilo), ...pieni(db.profilo) };
  return { nuovi, aggiornati };
}
