/* UTOPIA · Mora (cronometro attese) — l'app. Dati nel browser (localStorage); la copia automatica, se attivata, li salva cifrati. */
import { calcola, orarioNelGiorno, durata, FRANCHIGIA_MIN, TARIFFA_EURO, unisciViaggi } from "./calcolo.js";
import { aggiungi, verifica } from "./impronte.js";
import { cercaPosizione, distanzaMassima, aiutoPosizione, urlMappa } from "./posizione.js";
import { creaSincro, montaConto, servizioPronto, leggiConto } from "../assets/conto.js";

const CHIAVE = "utopia.attese.v1";
const EVENTI = [["arr", "Arrivato"], ["ini", "Inizio operazioni"], ["fin", "Fine operazioni"], ["par", "Partito"]];
const NOME = Object.fromEntries(EVENTI);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ora = (t) => new Date(t).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const giorno = (t) => new Date(t).toLocaleDateString("it-IT");
const euro = (n) => n.toLocaleString("it-IT", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
const ancora = (href, testo) => `<a href="${esc(href)}"${href.startsWith("https:") ? ' target="_blank" rel="noopener"' : ""}>${esc(testo)}</a>`;
const metri = (m) => m < 1000 ? `${m} m` : `${(m / 1000).toLocaleString("it-IT", { maximumFractionDigits: 1 })} km`;
const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

/* ---------- archivio ---------- */
let db = { viaggi: [], corrente: null, profilo: {} };
try { db = { ...db, ...JSON.parse(localStorage.getItem(CHIAVE) || "{}") }; } catch { /* nuovo archivio */ }
let sincro = null;
const salva = () => { try { localStorage.setItem(CHIAVE, JSON.stringify(db)); sincro?.pianifica(); } catch { esito("Memoria del browser piena o bloccata: i dati non sono stati salvati."); } };
const viaggio = () => db.viaggi.find((v) => v.id === db.corrente);
function nuovoViaggio() {
  const v = { id: id(), creato: Date.now(), dati: { op: "Carico" }, timbri: {}, catena: [] };
  db.viaggi.unshift(v); db.corrente = v.id; salva(); return v;
}
const profilo = () => db.profilo || {};
const tariffa = () => Number(profilo().tariffa) > 0 ? Number(profilo().tariffa) : TARIFFA_EURO;
const franchigia = () => profilo().franchigia !== undefined && profilo().franchigia !== "" ? Number(profilo().franchigia) : FRANCHIGIA_MIN;

function risultato(v, adesso = Date.now()) {
  const t = v.timbri;
  return calcola({
    arrivo: t.arr?.t, inizio: t.ini?.t, fine: t.fin?.t,
    appuntamento: t.arr ? orarioNelGiorno(v.dati.appuntamento, t.arr.t) : undefined,
    pattuitiMin: Number(v.dati.pattuitiMin) || 0,
    tariffa: v.tariffa ?? tariffa(), franchigia: v.franchigia ?? franchigia(), ora: adesso
  });
}

/* Impronte in ./impronte.js; ricerca della posizione e distanze in ./posizione.js. */

/* ---------- timbri ---------- */
// Senza posizione il timbro non vale: si salva solo quando il telefono dà un punto abbastanza preciso.
let occupato = false;
let inCorso = null; // il timbro che sta aspettando la posizione
function statoGps(testo) {
  const el = $("gps-stato");
  el.textContent = testo;
  el.className = "nota";
}
async function prendiPosizione(evento, cosa) {
  occupato = true; inCorso = evento; aiutoGps(null); disegna();
  statoGps(`${cosa}: cerco la posizione…`);
  const esito = await cercaPosizione(navigator.geolocation, { aggiorna: (m) => statoGps(`${cosa}: cerco la posizione… (precisione ${m.acc} m)`) });
  occupato = false; inCorso = null;
  if (!esito.posizione) statoGps("");
  return esito;
}
async function timbra(evento) {
  if (occupato) return;
  const t = Date.now();
  const esito = await prendiPosizione(evento, `${NOME[evento]} alle ${ora(t)}`);
  if (!esito.posizione) {
    aiutoGps(esito, { nonSalvato: "Timbro non salvato", etichetta: `Riprova «${NOME[evento]}»`, azione: () => timbra(evento) });
    disegna(); return;
  }
  const p = esito.posizione;
  const v = viaggio() || nuovoViaggio();
  const e = { tipo: "timbro", evento, t, ...p };
  await aggiungi(v, e);
  v.timbri[evento] = e;
  if (evento === "arr") { v.tariffa = tariffa(); v.franchigia = franchigia(); }
  salva();
  statoGps(`${NOME[evento]}: timbrato alle ${ora(t)}, posizione salvata (precisione ${p.acc} m).`);
  disegna();
}
async function correggi(evento) {
  const v = viaggio(); const vecchio = v?.timbri[evento]; if (!vecchio || occupato) return;
  const nuovo = prompt(`Nuovo orario per «${NOME[evento]}» (HH:MM). La correzione resta scritta nel registro, con l'ora e il luogo in cui la fai.`, ora(vecchio.t).slice(0, 5));
  if (!nuovo) return;
  const t = orarioNelGiorno(nuovo, vecchio.t);
  if (!t) return;
  const motivo = prompt("Motivo della correzione:", "Timbro dimenticato") || "non indicato";
  await salvaCorrezione(v.id, evento, t, motivo);
}
async function salvaCorrezione(idViaggio, evento, t, motivo) {
  const v = db.viaggi.find((x) => x.id === idViaggio); const vecchio = v?.timbri[evento]; if (!vecchio || occupato) return;
  const esito = await prendiPosizione(evento, `Correzione di «${NOME[evento]}»`);
  if (!esito.posizione) {
    aiutoGps(esito, { nonSalvato: "Correzione non salvata", etichetta: "Riprova la correzione", azione: () => salvaCorrezione(idViaggio, evento, t, motivo) });
    disegna(); return;
  }
  const e = { tipo: "correzione", evento, t, motivo, fatto: Date.now(), ...esito.posizione };
  await aggiungi(v, e);
  v.timbri[evento] = { ...vecchio, t, corretto: true };
  salva();
  statoGps(`Correzione salvata: «${NOME[evento]}» alle ${ora(t)}.`);
  disegna();
}
async function provaPosizione() {
  if (occupato) return;
  const esito = await prendiPosizione(null, "Attivo la posizione");
  if (esito.posizione) statoGps(`Posizione attiva (precisione ${esito.posizione.acc} m): ora puoi timbrare.`);
  else aiutoGps(esito, { etichetta: "Attiva la posizione", azione: provaPosizione });
}

/* ---------- aiuto quando manca la posizione: sulla stessa schermata, con il pulsante per riattivarla ---------- */
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const IN_APP = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const NATIVO = "HTMLGeolocationElement" in window; // pulsante del browser che sblocca la posizione anche dopo un rifiuto (Chrome 144 e successivi)
let sospeso = null; // { nonSalvato, etichetta, azione }: cosa ripetere quando la posizione torna
function aiutoGps(esito, riprova = null) {
  sospeso = esito ? riprova : null;
  $("gps-aiuto").classList.toggle("nascosto", !esito);
  if (!esito) return;
  const a = aiutoPosizione(esito, { iphone: IPHONE, app: IN_APP, nativo: NATIVO, nonSalvato: riprova?.nonSalvato });
  $("gps-aiuto-titolo").textContent = a.titolo;
  $("gps-aiuto-testo").textContent = a.testo;
  $("gps-aiuto-passi").innerHTML = a.passi.map((p) => `<li>${esc(p)}</li>`).join("");
  $("gps-aiuto-passi").classList.toggle("nascosto", !a.passi.length);
  $("gps-chiedi").classList.toggle("nascosto", !a.nativo);
  $("gps-riprova").classList.toggle("nascosto", !a.bottone);
  $("gps-riprova").textContent = riprova?.etichetta || "Attiva la posizione";
}

/* ---------- testo della richiesta ---------- */
function richiesta(v) {
  const r = risultato(v); const d = v.dati; const p = profilo(); const t = v.timbri;
  if (!t.arr) return "Timbra «Arrivato» per iniziare.";
  if (!t.ini && r.importo === 0) return `In attesa da ${durata(r.attesaMin)}. La richiesta si prepara da sola quando superi la franchigia di ${v.franchigia ?? franchigia()} minuti.`;
  if (r.importo === 0) return `Attesa di ${durata(r.attesaMin)}: entro la franchigia. Nessun indennizzo dovuto.`;
  const righe = [];
  righe.push(`Oggetto: richiesta di indennizzo per tempi di attesa${d.ddt ? " – " + d.ddt : ""}`, "");
  righe.push(`Spett.li ${d.committente || "[committente]"}${d.caricatore ? " e " + d.caricatore : ""},`, "");
  righe.push(`il giorno ${giorno(t.arr.t)}, presso ${d.luogo || "[luogo]"}, per l'operazione di ${(d.op || "carico").toLowerCase()}${d.ddt ? " relativa al " + d.ddt : ""}${p.targa ? " con il veicolo targato " + p.targa : ""}, il veicolo è arrivato alle ${ora(t.arr.t)}${d.appuntamento ? ` (appuntamento alle ${d.appuntamento})` : ""}${t.ini ? ` e le operazioni sono iniziate alle ${ora(t.ini.t)}` : ", e alle " + ora(Date.now()) + " le operazioni non erano ancora iniziate"}.`, "");
  if (r.oreAttesa) righe.push(`L'attesa è stata di ${durata(r.attesaMin)}${r.daAppuntamento ? " dall'orario di appuntamento" : ""}, ${r.oltreMin} minuti oltre la franchigia di ${v.franchigia ?? franchigia()} minuti: ${r.oreAttesa} ${r.oreAttesa === 1 ? "ora o frazione" : "ore o frazioni"}.`);
  if (r.oreOperazioni) righe.push(`Le operazioni sono durate ${durata(r.operazioniMin)}, ${r.oltreOperazioniMin} minuti oltre i ${d.pattuitiMin} minuti pattuiti: ${r.oreOperazioni} ${r.oreOperazioni === 1 ? "ora o frazione" : "ore o frazioni"}.`);
  righe.push("", `Ai sensi dell'art. 6-bis del D.Lgs. 286/2005, come modificato dall'art. 4 del D.L. 73/2025 convertito dalla L. 105/2025, chiedo il pagamento di ${euro(r.importo)} (${euro(v.tariffa ?? tariffa())} per ogni ora o frazione), dovuti da committente e caricatore in solido.`, "");
  righe.push("In allegato il registro dei tempi con orari, posizioni e impronte di verifica.", "", "Distinti saluti");
  if (p.nome || p.impresa) righe.push(p.nome || "", p.impresa || "", p.piva ? "P.IVA " + p.piva : "", p.pec || "");
  return righe.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/* ---------- report stampabile ---------- */
async function report(v) {
  const r = risultato(v); const d = v.dati; const p = profilo();
  const ok = await verifica(v);
  const dmax = distanzaMassima(EVENTI.map(([k]) => v.timbri[k]));
  $("v-report").innerHTML = `
  <h1 class="stretto">Registro tempi di attesa</h1>
  <p>${esc(d.op || "Carico")} del ${v.timbri.arr ? giorno(v.timbri.arr.t) : giorno(v.creato)} · ${esc(d.luogo || "")}</p>
  <table><tbody>
  <tr><th>Committente</th><td>${esc(d.committente)}</td></tr>
  <tr><th>Caricatore o destinatario</th><td>${esc(d.caricatore)}</td></tr>
  <tr><th>Documento</th><td>${esc(d.ddt)}</td></tr>
  <tr><th>Appuntamento</th><td>${esc(d.appuntamento || "non indicato")}</td></tr>
  <tr><th>Vettore</th><td>${esc([p.impresa, p.nome, p.targa && "targa " + p.targa].filter(Boolean).join(" · "))}</td></tr>
  <tr><th>Attesa</th><td>${durata(r.attesaMin)} (${r.oltreMin} min oltre la franchigia)</td></tr>
  ${r.oreOperazioni ? `<tr><th>Operazioni</th><td>${durata(r.operazioniMin)} (${r.oltreOperazioniMin} min oltre i pattuiti)</td></tr>` : ""}
  <tr><th>Indennizzo</th><td><b>${euro(r.importo)}</b></td></tr>
  ${d.note ? `<tr><th>Note</th><td>${esc(d.note)}</td></tr>` : ""}
  </tbody></table>
  <h2>Timbri</h2>
  <table><thead><tr><th>Evento</th><th>Ora</th><th>Posizione</th></tr></thead><tbody>
  ${v.catena.map((e) => `<tr><td>${e.tipo === "correzione" ? "Correzione: " : ""}${esc(NOME[e.evento])}${e.motivo ? " (" + esc(e.motivo) + ")" : ""}${e.fatto ? `<br>scritta il ${giorno(e.fatto)} alle ${ora(e.fatto)}` : ""}<br><code>${esc(e.h)}</code></td><td class="num">${giorno(e.t)} ${ora(e.t)}</td><td>${e.lat != null ? `<a href="${esc(urlMappa([{ ...e, nome: (e.tipo === "correzione" ? "Correzione: " : "") + NOME[e.evento] }], "https://utopia.dgrm.studio"))}">${e.lat}, ${e.lon}</a> (±${e.acc} m)` : "—"}</td></tr>`).join("")}
  </tbody></table>
  ${dmax != null ? `<p>Distanza massima tra i punti dei timbri: ${metri(dmax)}.</p>` : ""}
  <p class="${ok ? "integra" : "rotta"}">${ok ? "Catena delle impronte integra: nessun timbro modificato dopo la registrazione." : "Attenzione: la catena delle impronte non torna, un timbro è stato modificato."}</p>
  <p class="nota">Il codice sotto ogni riga è l'impronta digitale (SHA-256) di quella riga: si calcola dall'ora, dalla posizione e dall'impronta della riga prima. Se dopo si cambia anche un solo dato, da quella riga in poi le impronte non tornano più. Per una correzione, la posizione è il punto in cui è stata scritta. Le coordinate aprono il punto sulla mappa di UTOPIA.</p>
  <h2>Richiesta</h2><pre class="richiesta">${esc(richiesta(v))}</pre>
  <p class="nota">Generato con Mora, un'app UTOPIA (utopia.dgrm.studio). Le impronte si ricalcolano dal file di backup del viaggio con il programma di Mora, che è pubblico.</p>`;
}

/* ---------- disegno ---------- */
function disegna() {
  const v = viaggio();
  const r = v ? risultato(v) : calcola({});
  const fr = v?.franchigia ?? franchigia();
  const prossimo = v ? EVENTI.findIndex(([k]) => !v.timbri[k]) : 0;
  $("timbri").innerHTML = EVENTI.map(([k, l], i) => {
    const e = v?.timbri[k];
    const cls = e ? "fatto" : i === prossimo ? "prossimo" : "";
    const sotto = inCorso === k ? "Cerco la posizione…" : e ? `${e.corretto ? "Corretto" : "Timbrato"} ${ora(e.t)}` : i === prossimo ? "Tocca per timbrare" : "Dopo";
    return `<button type="button" class="timbro ${cls}" data-e="${k}" ${!e && i !== prossimo ? "disabled" : ""}${inCorso === k ? ' aria-busy="true"' : ""}>${l}<small>${sotto}</small></button>`;
  }).join("");
  const punti = v ? EVENTI.filter(([k]) => v.timbri[k]?.lat != null).map(([k, l]) => ({ ...v.timbri[k], nome: l })) : [];
  $("mappe").innerHTML = punti.length ? ancora(urlMappa(punti), punti.length > 1 ? "Vedi i timbri sulla mappa" : "Vedi il timbro sulla mappa") : "";
  $("attesa").textContent = durata(r.attesaMin);
  $("euro").textContent = euro(r.importo);
  const f = fr ? Math.min(1, r.attesaMin / fr) : 1;
  $("arco").style.strokeDashoffset = String(389.6 * (1 - f));
  $("arco").classList.toggle("oltre", r.attesaMin > fr);
  $("quadrante-testo").textContent = r.attesaMin > fr ? `+${r.oltreMin}′` : `${Math.max(0, fr - r.attesaMin)}′`;
  $("fase").textContent = !v?.timbri.arr ? "Tocca «Arrivato» quando arrivi al cancello"
    : !v.timbri.ini ? (r.attesaMin > fr ? "Franchigia superata: l'indennizzo cresce" : "Franchigia: minuti rimasti nel cerchio")
    : "Attesa chiusa";
  if (document.activeElement?.form?.id !== "viaggio") {
    const f2 = $("viaggio");
    for (const el of f2.elements) if (el.name) el.value = v?.dati[el.name] ?? (el.name === "op" ? "Carico" : "");
  }
  $("richiesta").textContent = v ? richiesta(v) : "Timbra «Arrivato» per iniziare.";
  $("blocco-richiesta").classList.toggle("nascosto", !v?.timbri?.arr);
  $("benvenuto").classList.toggle("nascosto", Boolean(profilo().nome) || Boolean(db.benvenutoVisto));
  const p = profilo();
  $("email-nota").textContent = p.pec ? "" : "Aggiungi nome, impresa e PEC in «I tuoi dati» per firmare la richiesta.";
}

function disegnaStorico() {
  const mese = new Date(); mese.setDate(1); mese.setHours(0, 0, 0, 0);
  const conArrivo = db.viaggi.filter((v) => v.timbri.arr);
  const delMese = conArrivo.filter((v) => v.timbri.arr.t >= mese.getTime());
  const somma = (a) => a.reduce((s, v) => s + risultato(v).importo, 0);
  $("totali").innerHTML = `<div><span class="etichetta">Viaggi questo mese</span><b>${delMese.length}</b></div><div><span class="etichetta">Maturato questo mese</span><b>${euro(somma(delMese))}</b></div><div><span class="etichetta">Maturato in totale</span><b>${euro(somma(conArrivo))}</b></div>`;
  const perCliente = {};
  for (const v of conArrivo) { const c = v.dati.committente || "Senza committente"; perCliente[c] = (perCliente[c] || 0) + risultato(v).importo; }
  $("elenco").innerHTML = conArrivo.length ? conArrivo.map((v) => {
    const r = risultato(v);
    return `<li><span><b>${esc(v.dati.committente || "Senza committente")}</b> · ${esc(v.dati.op || "")}</span><span class="importo">${euro(r.importo)}</span>
    <span class="riga2">${[giorno(v.timbri.arr.t), esc(v.dati.luogo || ""), "attesa " + durata(r.attesaMin), v.id === db.corrente ? "in corso" : ""].filter(Boolean).join(" · ")}</span>
    <span class="riga2"><button type="button" data-apri="${v.id}">Apri</button> · <button type="button" data-report="${v.id}">Stampa registro</button> · <button type="button" data-elimina="${v.id}">Elimina</button></span></li>`;
  }).join("") + `<li><span class="riga2">Per committente: ${Object.entries(perCliente).map(([c, e]) => esc(c) + " " + euro(e)).join(" · ")}</span></li>` : `<li><span class="riga2">Ancora nessun viaggio registrato.</span></li>`;
}

/* ---------- navigazione ---------- */
const VISTE = ["viaggio", "storico", "profilo", "info"];
function mostra() {
  const h = location.hash.slice(1);
  const vista = VISTE.includes(h) ? h : "viaggio";
  for (const s of document.querySelectorAll("section")) s.classList.toggle("nascosto", s.id !== "v-" + vista);
  for (const a of document.querySelectorAll(".schede a")) a.toggleAttribute("aria-current", false), a.dataset.v === vista && a.setAttribute("aria-current", "page");
  if (vista === "storico") disegnaStorico();
  if (vista === "profilo") for (const el of $("profilo").elements) if (el.name) el.value = profilo()[el.name] ?? "";
}

/* ---------- azioni ---------- */
function esito(t) { $("esito").textContent = t; setTimeout(() => { if ($("esito").textContent === t) $("esito").textContent = ""; }, 4000); }
async function copia(testo, dove = esito) {
  try { await navigator.clipboard.writeText(testo); dove("Copiato."); } catch { dove("Copia non riuscita: seleziona il testo a mano."); }
}
let premuto;
$("timbri").addEventListener("pointerdown", (ev) => { clearTimeout(premuto); premuto = null; const b = ev.target.closest("[data-e]"); if (b && viaggio()?.timbri[b.dataset.e]) premuto = setTimeout(() => { premuto = "lungo"; correggi(b.dataset.e); }, 700); });
$("timbri").addEventListener("pointerup", () => { if (premuto !== "lungo") clearTimeout(premuto); });
$("timbri").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-e]"); if (!b || b.disabled) return;
  if (premuto === "lungo") { premuto = null; return; }
  if (!viaggio()?.timbri[b.dataset.e]) timbra(b.dataset.e);
});
$("timbri").addEventListener("contextmenu", (ev) => { if (ev.target.closest("[data-e]")) ev.preventDefault(); });
$("viaggio").addEventListener("input", (ev) => {
  const v = viaggio() || nuovoViaggio();
  if (ev.target.name) v.dati[ev.target.name] = ev.target.value;
  salva(); disegna();
});
$("gps-riprova").addEventListener("click", () => (sospeso ? sospeso.azione() : provaPosizione()));
$("gps-chiedi").addEventListener("location", (ev) => {
  const g = ev.currentTarget;
  if (g.position) { const s = sospeso; aiutoGps(null); if (s) s.azione(); else statoGps("Posizione attiva: ora puoi timbrare."); }
  else if (g.error) aiutoGps({ errore: g.error.code === 1 ? "negata" : "non trovata" }, sospeso);
});
// Posizione già bloccata quando si apre Mora: lo si dice subito, prima di arrivare al cancello.
navigator.permissions?.query({ name: "geolocation" }).then((st) => {
  if (st.state === "denied" && !occupato && !sospeso) aiutoGps({ errore: "negata" }, { etichetta: "Attiva la posizione", azione: provaPosizione });
}).catch(() => {});
$("benvenuto-dopo").addEventListener("click", () => { db.benvenutoVisto = true; salva(); disegna(); });
$("profilo").addEventListener("input", (ev) => { db.profilo = { ...profilo(), [ev.target.name]: ev.target.value }; salva(); });
$("copia").addEventListener("click", () => copia($("richiesta").textContent));
$("condividi").addEventListener("click", async () => {
  const v = viaggio(); if (!v) return;
  const testo = $("richiesta").textContent;
  if (navigator.share) { try { await navigator.share({ title: "Richiesta di indennizzo", text: testo }); return; } catch { /* annullato */ } }
  location.href = "mailto:?subject=" + encodeURIComponent("Richiesta di indennizzo per tempi di attesa") + "&body=" + encodeURIComponent(testo);
});
$("stampa").addEventListener("click", async (ev) => { ev.preventDefault(); const v = viaggio(); if (!v) return; await report(v); window.print(); });
$("nuovo").addEventListener("click", () => {
  const v = viaggio();
  if (v && v.timbri.arr && !confirm("Chiudere questo viaggio? Resta nello storico.")) return;
  if (v && !v.timbri.arr) db.viaggi = db.viaggi.filter((x) => x !== v);
  db.corrente = null; salva(); statoGps(""); disegna(); scrollTo(0, 0);
});
$("elenco").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.apri) { db.corrente = b.dataset.apri; salva(); location.hash = "#viaggio"; disegna(); }
  if (b.dataset.report) { const v = db.viaggi.find((x) => x.id === b.dataset.report); await report(v); window.print(); }
  if (b.dataset.elimina && confirm("Eliminare questo viaggio? Non si può annullare.")) {
    db.viaggi = db.viaggi.filter((x) => x.id !== b.dataset.elimina);
    if (db.corrente === b.dataset.elimina) db.corrente = null;
    salva(); disegnaStorico(); disegna();
  }
});
const csvCampo = (s) => `"${String(s ?? "").replace(/"/g, '""')}"`;
$("esporta").addEventListener("click", () => {
  const righe = [["data", "committente", "caricatore", "luogo", "operazione", "documento", "arrivo", "inizio", "fine", "partenza", "attesa_min", "oltre_min", "importo_euro"]];
  for (const v of db.viaggi.filter((x) => x.timbri.arr)) {
    const r = risultato(v); const t = v.timbri;
    righe.push([giorno(t.arr.t), v.dati.committente, v.dati.caricatore, v.dati.luogo, v.dati.op, v.dati.ddt, ...["arr", "ini", "fin", "par"].map((k) => t[k] ? ora(t[k].t) : ""), r.attesaMin, r.oltreMin, r.importo]);
  }
  copia(righe.map((r) => r.map(csvCampo).join(";")).join("\n"), (t) => { $("importa-esito").textContent = t; });
});
$("esporta-json").addEventListener("click", () => copia(JSON.stringify({ formato: "utopia.attese.v1", viaggi: db.viaggi, profilo: profilo() }), (t) => { $("importa-esito").textContent = t; }));
$("importa").addEventListener("click", () => {
  try {
    const dati = JSON.parse($("importa-testo").value);
    if (dati.formato !== "utopia.attese.v1" || !Array.isArray(dati.viaggi)) throw new Error();
    const noti = new Set(db.viaggi.map((v) => v.id));
    const nuovi = dati.viaggi.filter((v) => v && v.id && !noti.has(v.id) && v.timbri && Array.isArray(v.catena));
    db.viaggi.push(...nuovi);
    if (!Object.keys(profilo()).length && dati.profilo) db.profilo = dati.profilo;
    salva(); disegnaStorico();
    $("importa-esito").textContent = `Ripristinati ${nuovi.length} viaggi.`;
  } catch { $("importa-esito").textContent = "Il testo non è un backup valido."; }
});

/* copia automatica cifrata (facoltativa) */
sincro = creaSincro({
  app: "mora",
  esporta: () => ({ formato: "utopia.attese.v1", viaggi: db.viaggi, profilo: profilo() }),
  unisci: async (remoto) => { const r = unisciViaggi(db, remoto); salva(); if (r.nuovi || r.aggiornati) { disegna(); disegnaStorico(); } }
});
montaConto($("conto"), sincro, { cosa: "L'elenco dei viaggi" });
if (leggiConto()) $("conto-sezione").classList.remove("nascosto");
else servizioPronto().then((ok) => $("conto-sezione").classList.toggle("nascosto", !ok));
sincro.sincronizza();

addEventListener("hashchange", mostra);
mostra(); disegna();
setInterval(() => { if (!document.hidden && viaggio()?.timbri.arr && !viaggio().timbri.ini) disegna(); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) disegna(); });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
