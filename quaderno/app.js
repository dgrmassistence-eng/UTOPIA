/* UTOPIA · Georgica (quaderno di campagna) — l'app. Dati nel browser (localStorage); la copia automatica, se attivata, li salva cifrati. */
import {
  FORMATO, USI, UNITA, COLTURE, BBCH, quantitaTotale, dataMinimaRaccolta, mancanti, cercaProdotti, avvisiProdotto,
  itData, contenuto, aggiungiEvento, verificaCatena, esportaCSV, esportaJSON, ordina, nuoviDaBackup, unisciRemoto, leggiStorico, modelloStorico
} from "./registro.js";
import { creaSincro, montaConto, servizioPronto, leggiConto } from "../assets/conto.js";

const CHIAVE = "utopia.quaderno.v1";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nuovoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const oggi = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const adessoHHMM = () => new Date().toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const num = (x) => Number(String(x ?? "").replace(",", "."));
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString("it-IT", { maximumFractionDigits: 3 }) : "");
const nomeUso = (c) => (USI.find(([k]) => k === c) || [, c || ""])[1];

/* ---------- archivio ---------- */
let db = { azienda: {}, appezzamenti: [], trattamenti: [], catena: [], bozza: null, modifica: null, recenti: [], carenze: {} };
try { db = { ...db, ...JSON.parse(localStorage.getItem(CHIAVE) || "{}") }; } catch { /* archivio nuovo */ }
let sincro = null;
function salva() {
  try { localStorage.setItem(CHIAVE, JSON.stringify(db)); sincro?.pianifica(); return true; }
  catch { esito("Memoria del browser piena o bloccata: i dati NON sono stati salvati."); return false; }
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

function bozzaVuota(base = {}) {
  return { uso: "campo", unita: "l/ha", data: oggi(), ora: adessoHHMM(), operatore: db.azienda.operatore || "", ...base, inSospeso: false };
}
const bozza = () => db.bozza || (db.bozza = bozzaVuota());

/* ---------- prodotti ---------- */
let prodotti = [];
let aggiornati = "";
fetch("/quaderno/prodotti.json").then((r) => r.json()).then((d) => {
  prodotti = d.prodotti; aggiornati = d.aggiornato;
  $("banca-dati").textContent = `Elenco del Ministero della Salute aggiornato al ${itData(aggiornati)}: ${prodotti.length.toLocaleString("it-IT")} prodotti. Controlla sempre l'etichetta.`;
  if ($("cerca").value) cerca();
}).catch(() => {
  $("banca-dati").textContent = "Elenco dei prodotti non disponibile senza rete al primo uso: scrivi nome e numero di registrazione qui sotto.";
  $("manuale").open = true;
});

function cerca() {
  const q = $("cerca").value;
  const trovati = cercaProdotti(prodotti, q, 15);
  $("risultati").innerHTML = q.trim().length < 2 ? "" : trovati.length ? trovati.map((p, i) =>
    `<li><button type="button" data-i="${i}">${esc(p.nome)} <small>n. ${esc(p.registrazione)} · ${esc(p.sostanze || p.attivita)}${/Revocato|Scaduto|Sospeso/.test(p.stato) ? ` · <span class="no">${esc(p.stato)}</span>` : ""}</small></button></li>`).join("")
    : `<li><small>Nessun prodotto trovato. Se è nuovo, scrivilo in «Il prodotto non è nell'elenco».</small></li>`;
  $("risultati").trovati = trovati;
}
function scegliProdotto(p) {
  const b = bozza();
  b.prodotto = p; b.inSospeso = true;
  const chiave = p.registrazione + "|" + (b.eppo || b.coltura || "");
  if ((b.carenza === undefined || b.carenza === "") && db.carenze[chiave] !== undefined) b.carenza = db.carenze[chiave];
  $("cerca").value = ""; $("risultati").innerHTML = "";
  salva(); disegnaForm();
}

/* ---------- form del trattamento ---------- */
const CAMPI_FORM = ["luogo", "riferimento", "uso", "superficie", "seme", "coltura", "eppo", "dose", "unita", "acqua", "data", "ora", "bbch", "avversita", "carenza", "operatore", "note"];

function riempiOpzioni() {
  const usi = USI.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join("");
  $("uso").innerHTML = usi; $("uso-app").innerHTML = usi;
  $("colture").innerHTML = COLTURE.map(([n, c]) => `<option value="${esc(n)}">${c}</option>`).join("");
  $("bbch").innerHTML = BBCH.flatMap(([d, n]) => [`<option value="${d}0">${esc(n)}</option>`, `<option value="${d}5">${esc(n)}, a metà</option>`]).join("");
}
function opzioniUnita(uso) {
  const perSeme = uso === "sementi";
  return Object.keys(UNITA).filter((u) => (UNITA[u].per === "q") === perSeme);
}

function calcolati(b) {
  const q = quantitaTotale(b);
  return { quantita: q?.quantita, misura: q?.misura, raccoltaDal: dataMinimaRaccolta(b.data, b.carenza) };
}

function disegnaForm() {
  const b = bozza();
  const f = $("tratt");
  const unita = opzioniUnita(b.uso);
  if (!unita.includes(b.unita)) b.unita = unita[0];
  $("unita").innerHTML = unita.map((u) => `<option>${u}</option>`).join("");
  if (!f.contains(document.activeElement) || document.activeElement.tagName === "BUTTON") {
    for (const k of CAMPI_FORM) if (f.elements[k]) f.elements[k].value = b[k] ?? "";
  } else {
    for (const k of CAMPI_FORM) if (f.elements[k] && f.elements[k] !== document.activeElement) f.elements[k].value = b[k] ?? "";
  }
  const sementi = b.uso === "sementi" || b.uso === "postraccolta";
  for (const el of f.querySelectorAll(".per-seme")) el.classList.toggle("nascosto", !sementi && UNITA[b.unita]?.per !== "q");
  for (const el of f.querySelectorAll(".per-superficie")) el.classList.toggle("nascosto", b.uso === "sementi");
  for (const el of f.querySelectorAll(".per-acqua")) el.classList.toggle("nascosto", UNITA[b.unita]?.per !== "hl");

  // Appezzamenti
  $("scelta-appezzamento").innerHTML = db.appezzamenti.map((a) =>
    `<button type="button" data-app="${a.id}" aria-pressed="${b.appezzamento === a.id}">${esc(a.nome)}<small>${[a.coltura, a.superficie && fmt(num(a.superficie)) + " ha"].filter(Boolean).map(esc).join(" · ")}</small></button>`).join("")
    || "";

  // Prodotto
  const p = b.prodotto;
  $("prodotto-scelto").classList.toggle("nascosto", !p?.nome || p.manuale);
  if (p?.nome && !p.manuale) $("prodotto-scelto").innerHTML = `<div><b>${esc(p.nome)}</b><small>n. registrazione ${esc(p.registrazione)}${p.sostanze ? " · " + esc(p.sostanze) : ""}${p.titolare ? " · " + esc(p.titolare) : ""}</small></div><button type="button" id="togli-prodotto">Cambia</button>`;
  for (const [campo, v] of [["pnome", p?.manuale ? p.nome : ""], ["preg", p?.manuale ? p.registrazione : ""]])
    if (document.activeElement !== f.elements[campo]) f.elements[campo].value = v || "";
  $("recenti").innerHTML = db.recenti.filter((r) => r.registrazione !== p?.registrazione).slice(0, 6).map((r, i) =>
    `<button type="button" data-recente="${i}">${esc(r.nome)}<small>n. ${esc(r.registrazione)}</small></button>`).join("");

  // Totale e riepilogo
  const c = calcolati(b);
  $("totale").textContent = c.quantita ? `Quantità totale: ${fmt(c.quantita)} ${c.misura} di prodotto` : "";
  const sup = b.uso === "sementi" ? (b.seme ? fmt(num(b.seme)) + " kg di seme" : "") : (b.superficie ? fmt(num(b.superficie)) + " ha" : "");
  const righe = [
    ["Quando", [itData(b.data), b.ora].filter(Boolean).join(" alle ")],
    ["Dove", [b.luogo, sup, b.riferimento].filter(Boolean).join(" · ")],
    ["Coltura", [b.coltura, b.eppo && `(${b.eppo})`, b.bbch && `BBCH ${b.bbch}`].filter(Boolean).join(" ")],
    ["Prodotto", p?.nome ? `${p.nome} (n. ${p.registrazione || "?"})` : ""],
    ["Dose", b.dose ? `${b.dose} ${b.unita}${c.quantita ? ` · totale ${fmt(c.quantita)} ${c.misura}` : ""}` : ""],
    ["Contro", b.avversita],
    ["Raccolta", c.raccoltaDal ? `non prima del ${itData(c.raccoltaDal)} (${b.carenza} giorni di carenza)` : ""]
  ].filter(([, v]) => v);
  $("riepilogo").innerHTML = righe.length ? `<dl>${righe.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : `<p class="nota">Compila i passi sopra: qui vedi il riepilogo prima di registrare.</p>`;

  const avvisi = avvisiProdotto(p?.manuale ? null : p, b.data);
  const manca = mancanti(b);
  if (b.data && b.data > oggi()) avvisi.push("La data è nel futuro: il registro riguarda i trattamenti fatti.");
  $("avvisi").innerHTML = avvisi.map((a) => `<li>${esc(a)}</li>`).join("")
    + (manca.length ? `<li>Manca: ${esc(manca.join(", "))}.</li>` : `<li class="ok">Tutto pronto per la registrazione.</li>`);

  $("benvenuto").classList.toggle("nascosto", db.appezzamenti.length > 0 || Boolean(db.benvenutoVisto) || db.trattamenti.length > 0);
  const correggendo = Boolean(db.modifica);
  $("titolo-form").textContent = correggendo ? "Correggi trattamento" : "Nuovo trattamento";
  $("registra").textContent = correggendo ? "Salva la correzione" : "Registra il trattamento";
  $("annulla").textContent = correggendo ? "Annulla la correzione" : "Svuota";
  $("correzione-avviso").classList.toggle("nascosto", !correggendo);
  if (correggendo) $("correzione-avviso").textContent = "Stai correggendo un trattamento già registrato. Ti chiederemo il motivo: la correzione resta scritta nel registro.";
}

function aggiornaDaForm(ev) {
  const el = ev.target; const b = bozza();
  // I campi di testo si aggiornano già a ogni tasto: il «change» all'uscita dal campo ridisegnerebbe
  // il modulo proprio mentre si tocca un risultato o un appezzamento, e il tocco andrebbe perso.
  if (ev.type === "change" && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && !["checkbox", "radio", "date", "time"].includes(el.type)))) return;
  if (el.id === "cerca") return cerca();
  if (el.name === "pnome" || el.name === "preg") {
    const f = $("tratt");
    b.prodotto = { nome: f.elements.pnome.value.trim(), registrazione: f.elements.preg.value.trim(), manuale: true };
  } else if (CAMPI_FORM.includes(el.name)) {
    b[el.name] = el.value;
    if (el.name === "coltura") {
      const c = COLTURE.find(([n]) => n.toLowerCase() === el.value.trim().toLowerCase());
      if (c) b.eppo = c[1];
    }
    if (el.name === "eppo") b.eppo = el.value.toUpperCase();
    if (el.name === "luogo") b.appezzamento = (db.appezzamenti.find((a) => a.nome === el.value) || {}).id;
  } else return;
  b.inSospeso = true;
  salva(); disegnaForm();
}

async function registra(ev) {
  ev.preventDefault();
  const b = bozza();
  const manca = mancanti(b);
  if (manca.length) { for (const d of document.querySelectorAll("#tratt details.altri")) d.open = true; esito("Prima di registrare manca: " + manca.join(", ") + "."); return; }
  const c = calcolati(b);
  const dati = {
    uso: b.uso, luogo: b.luogo.trim(), riferimento: b.riferimento || "", appezzamento: b.appezzamento || "",
    superficie: b.superficie || "", seme: b.seme || "", coltura: b.coltura || "", eppo: (b.eppo || "").toUpperCase(), bbch: b.bbch || "",
    prodotto: { nome: b.prodotto.nome, registrazione: b.prodotto.registrazione, sostanze: b.prodotto.sostanze || "", manuale: Boolean(b.prodotto.manuale) },
    dose: b.dose, unita: b.unita, acqua: UNITA[b.unita].per === "hl" ? b.acqua : "",
    quantita: c.quantita ?? "", misura: c.misura ?? "", data: b.data, ora: b.ora || "",
    avversita: b.avversita || "", carenza: b.carenza ?? "", raccoltaDal: c.raccoltaDal, operatore: b.operatore || "", note: b.note || ""
  };
  if (db.modifica) {
    const t = db.trattamenti.find((x) => x.id === db.modifica);
    if (!t) { db.modifica = null; return esito("Il trattamento da correggere non c'è più."); }
    const motivo = prompt("Motivo della correzione (resta scritto nel registro):", "Errore di battitura");
    if (motivo === null) return;
    const prima = contenuto(t);
    Object.assign(t, dati);
    t.storia = [...(t.storia || []), { t: Date.now(), motivo: motivo || "non indicato", prima }];
    await aggiungiEvento(db.catena, { tipo: "correzione", id: t.id, t: Date.now(), dati: contenuto(t), motivo: motivo || "non indicato" });
    db.modifica = null;
    db.bozza = bozzaVuota();
    if (salva()) { esito("Correzione salvata."); location.hash = "#registro"; }
  } else {
    const t = { id: nuovoId(), stato: "registrato", creato: Date.now(), registrato: Date.now(), ...dati };
    db.trattamenti.push(t);
    await aggiungiEvento(db.catena, { tipo: "registrazione", id: t.id, t: t.registrato, dati: contenuto(t) });
    db.recenti = [dati.prodotto, ...db.recenti.filter((r) => r.registrazione !== dati.prodotto.registrazione)].slice(0, 12);
    if (dati.carenza !== "") db.carenze[dati.prodotto.registrazione + "|" + (dati.eppo || dati.coltura)] = dati.carenza;
    // Per il campo successivo si tengono prodotto e dose: spesso si tratta più di un appezzamento di fila.
    db.bozza = bozzaVuota({ prodotto: b.prodotto, dose: b.dose, unita: b.unita, acqua: b.acqua, data: b.data, ora: b.ora, avversita: b.avversita, carenza: b.carenza, operatore: b.operatore, uso: b.uso });
    if (salva()) esito(`Registrato: ${dati.prodotto.nome} su ${dati.luogo}. Prodotto e dose restano pronti per il prossimo appezzamento.`);
  }
  disegnaForm(); scrollTo(0, 0);
}

/* ---------- registro ---------- */
const registrati = () => db.trattamenti.filter((t) => t.stato === "registrato");
function disegnaRegistro() {
  const tutti = registrati();
  const anni = [...new Set(tutti.map((t) => (t.data || "").slice(0, 4)).filter(Boolean))].sort().reverse();
  const annoOra = String(new Date().getFullYear());
  if (!anni.includes(annoOra)) anni.unshift(annoOra);
  const sel = $("anno").value || annoOra;
  $("anno").innerHTML = anni.map((a) => `<option ${a === sel ? "selected" : ""}>${a}</option>`).concat(`<option value="tutti" ${sel === "tutti" ? "selected" : ""}>Tutti</option>`).join("");
  const luoghi = [...new Set(tutti.map((t) => t.luogo))].sort((a, b) => a.localeCompare(b, "it"));
  const selL = $("filtro-luogo").value;
  $("filtro-luogo").innerHTML = `<option value="">Tutti</option>` + luoghi.map((l) => `<option ${l === selL ? "selected" : ""}>${esc(l)}</option>`).join("");
  const lista = ordina(filtrati());
  const ettari = lista.reduce((s, t) => s + (num(t.superficie) || 0), 0);
  $("totali").innerHTML = `<div><span class="etichetta">Trattamenti</span><b>${lista.length}</b></div><div><span class="etichetta">Ettari trattati</span><b>${fmt(Math.round(ettari * 100) / 100)}</b></div><div><span class="etichetta">Prodotti diversi</span><b>${new Set(lista.map((t) => t.prodotto.registrazione)).size}</b></div>`;
  $("elenco").innerHTML = lista.length ? lista.map((t) => `<li>
    <span><b>${esc(t.prodotto.nome)}</b> · ${esc(t.luogo)}</span><span class="destra">${esc(t.dose)} ${esc(t.unita)}</span>
    <span class="riga2">${esc([itData(t.data) + (t.ora ? " " + t.ora : ""), t.coltura, t.bbch && "BBCH " + t.bbch, t.avversita, t.quantita && `totale ${fmt(num(t.quantita))} ${t.misura}`].filter(Boolean).join(" · "))}</span>
    ${t.raccoltaDal ? `<span class="riga2">Raccolta non prima del ${itData(t.raccoltaDal)}</span>` : ""}
    <span class="riga2">${t.storia?.length ? `<span class="corretto">Corretto ${t.storia.length} ${t.storia.length === 1 ? "volta" : "volte"} · </span>` : ""}<button type="button" data-correggi="${t.id}">Correggi</button> · <button type="button" data-elimina="${t.id}">Elimina</button></span>
  </li>`).join("") : `<li><span class="riga2">Nessun trattamento registrato${sel !== "tutti" ? " nel " + esc(sel) : ""}.</span></li>`;
  $("bozza-avviso").classList.toggle("nascosto", !(db.bozza?.inSospeso || db.modifica));
  verificaCatena(db.catena, db.trattamenti).then((ok) => {
    $("integrita").className = ok ? "integra" : "rotta";
    $("integrita").textContent = !tutti.length ? "" : ok ? "Registro integro: nessuna modifica fuori dall'app." : "Attenzione: la catena delle impronte non torna, il registro è stato modificato fuori dall'app.";
  });
}
function filtrati() {
  const anno = $("anno").value || String(new Date().getFullYear());
  const luogo = $("filtro-luogo").value;
  return registrati().filter((t) => (anno === "tutti" || (t.data || "").startsWith(anno)) && (!luogo || t.luogo === luogo));
}

async function elimina(id) {
  const t = db.trattamenti.find((x) => x.id === id); if (!t) return;
  if (!confirm(`Eliminare il trattamento con ${t.prodotto.nome} del ${itData(t.data)}? L'eliminazione resta scritta nella catena delle impronte.`)) return;
  const motivo = prompt("Motivo dell'eliminazione:", "Registrato due volte");
  if (motivo === null) return;
  t.stato = "eliminato"; t.eliminato = { t: Date.now(), motivo: motivo || "non indicato" };
  await aggiungiEvento(db.catena, { tipo: "eliminazione", id, t: Date.now(), motivo: motivo || "non indicato" });
  salva(); disegnaRegistro();
}
function correggi(id) {
  const t = db.trattamenti.find((x) => x.id === id); if (!t) return;
  if (db.bozza?.inSospeso && !db.modifica && !confirm("Hai un trattamento non finito: lo sostituisco con quello da correggere?")) return;
  db.modifica = id;
  db.bozza = { ...structuredClone(t), inSospeso: true };
  salva(); location.hash = "#nuovo"; disegnaForm();
}

/* ---------- export ---------- */
function scarica(nome, testo, tipo) {
  const url = URL.createObjectURL(new Blob([testo], { type: tipo }));
  const a = document.createElement("a");
  a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const nomeFile = (est) => `quaderno-di-campagna-${(db.azienda.nome || "azienda").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${oggi()}.${est}`;

async function report() {
  const lista = ordina(filtrati()).reverse();
  const a = db.azienda; const ok = await verificaCatena(db.catena, db.trattamenti);
  const anno = $("anno").value;
  $("v-report").innerHTML = `
  <h1 class="stretto">Registro dei trattamenti fitosanitari</h1>
  <p><b>${esc(a.nome || "Azienda")}</b>${a.cuaa ? " · CUAA " + esc(a.cuaa) : ""}${a.piva ? " · P.IVA " + esc(a.piva) : ""}${a.sede ? " · " + esc(a.sede) : ""}${a.patentino ? " · certificato di abilitazione n. " + esc(a.patentino) : ""}</p>
  <p>${anno === "tutti" ? "Tutti gli anni" : "Anno " + esc(anno)}${$("filtro-luogo").value ? " · " + esc($("filtro-luogo").value) : ""} · ${lista.length} trattamenti · stampato il ${itData(oggi())}</p>
  <table><thead><tr><th>Data e ora</th><th>Uso</th><th>Appezzamento</th><th>Superficie</th><th>Coltura (EPPO) · BBCH</th><th>Prodotto · n. reg.</th><th>Dose</th><th>Totale</th><th>Avversità</th><th>Carenza · raccolta dal</th><th>Operatore</th></tr></thead><tbody>
  ${lista.map((t) => `<tr><td>${itData(t.data)} ${esc(t.ora)}</td><td>${esc(nomeUso(t.uso))}</td><td>${esc(t.luogo)}${t.riferimento ? "<br>" + esc(t.riferimento) : ""}</td><td>${t.uso === "sementi" ? esc(t.seme) + " kg" : esc(t.superficie) + " ha"}</td><td>${esc(t.coltura)} ${t.eppo ? "(" + esc(t.eppo) + ")" : ""}${t.bbch ? " · " + esc(t.bbch) : ""}</td><td>${esc(t.prodotto.nome)} · ${esc(t.prodotto.registrazione)}</td><td>${esc(t.dose)} ${esc(t.unita)}${t.acqua ? "<br>" + esc(t.acqua) + " l/ha" : ""}</td><td>${t.quantita ? fmt(num(t.quantita)) + " " + esc(t.misura) : ""}</td><td>${esc(t.avversita)}</td><td>${t.carenza !== "" ? esc(t.carenza) + " gg · " + itData(t.raccoltaDal) : ""}</td><td>${esc(t.operatore)}${t.storia?.length ? "<br><i>corretto: " + t.storia.map((s) => esc(s.motivo)).join("; ") + "</i>" : ""}${t.note ? "<br>" + esc(t.note) : ""}</td></tr>`).join("")}
  </tbody></table>
  <p class="${ok ? "integra" : "rotta"}">${ok ? "Catena delle impronte integra: nessuna modifica fuori dall'app." : "Attenzione: la catena delle impronte non torna."}${db.catena.length ? ` Ultima impronta: <code>${esc(db.catena[db.catena.length - 1].h)}</code>` : ""}</p>
  <p class="nota">Registro tenuto con Georgica, un'app UTOPIA (utopia.dgrm.studio), secondo il Reg. (UE) 1107/2009 art. 67 e il Reg. di esecuzione (UE) 2023/564. Il formato leggibile da macchina è il file CSV o JSON esportato dall'app.</p>`;
}

/* ---------- appezzamenti ---------- */
function disegnaAppezzamenti() {
  $("elenco-app").innerHTML = db.appezzamenti.length ? db.appezzamenti.map((a) => `<li>
    <span><b>${esc(a.nome)}</b>${a.coltura ? " · " + esc(a.coltura) : ""}</span><span class="destra">${a.superficie ? fmt(num(a.superficie)) + " ha" : ""}</span>
    <span class="riga2">${esc([a.riferimento, a.eppo, nomeUso(a.uso)].filter(Boolean).join(" · "))}</span>
    <span class="riga2"><button type="button" data-modapp="${a.id}">Modifica</button> · <button type="button" data-eliapp="${a.id}">Elimina</button></span></li>`).join("")
    : `<li><span class="riga2">Ancora nessun appezzamento.</span></li>`;
}
function caricaAppezzamento(a = {}) {
  const f = $("appezzamento");
  for (const el of f.elements) if (el.name) el.value = a[el.name] ?? (el.name === "uso" ? "campo" : "");
  $("titolo-app").textContent = a.id ? "Modifica appezzamento" : "Nuovo appezzamento";
  $("annulla-app").classList.toggle("nascosto", !a.id);
}
function scegliAppezzamento(id) {
  const a = db.appezzamenti.find((x) => x.id === id); if (!a) return;
  const b = bozza();
  Object.assign(b, { appezzamento: a.id, luogo: a.nome, riferimento: a.riferimento || "", superficie: a.superficie || "", coltura: a.coltura || "", eppo: a.eppo || "", uso: a.uso || b.uso, inSospeso: true });
  if (b.prodotto?.registrazione && (b.carenza === undefined || b.carenza === "")) {
    const k = b.prodotto.registrazione + "|" + (b.eppo || b.coltura);
    if (db.carenze[k] !== undefined) b.carenza = db.carenze[k];
  }
  salva(); disegnaForm();
}

/* ---------- navigazione ---------- */
const VISTE = ["nuovo", "registro", "appezzamenti", "azienda", "info"];
function mostra() {
  const h = location.hash.slice(1);
  const vista = VISTE.includes(h) ? h : "nuovo";
  for (const s of document.querySelectorAll("section")) s.classList.toggle("nascosto", s.id !== "v-" + vista);
  for (const a of document.querySelectorAll(".schede a")) a.toggleAttribute("aria-current", false), a.dataset.v === vista && a.setAttribute("aria-current", "page");
  if (vista === "nuovo") disegnaForm();
  if (vista === "registro") disegnaRegistro();
  if (vista === "appezzamenti") disegnaAppezzamenti();
  if (vista === "azienda") for (const el of $("azienda").elements) if (el.name) el.value = db.azienda[el.name] ?? "";
}
function esito(t) { $("esito").textContent = t; }

/* ---------- eventi ---------- */
riempiOpzioni();
$("tratt").addEventListener("input", aggiornaDaForm);
$("tratt").addEventListener("change", aggiornaDaForm);
$("tratt").addEventListener("submit", registra);
$("tratt").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.app) scegliAppezzamento(b.dataset.app);
  if (b.dataset.i !== undefined) scegliProdotto($("risultati").trovati[Number(b.dataset.i)]);
  if (b.dataset.recente !== undefined) scegliProdotto(db.recenti.filter((r) => r.registrazione !== bozza().prodotto?.registrazione)[Number(b.dataset.recente)]);
  if (b.id === "togli-prodotto") { bozza().prodotto = null; salva(); disegnaForm(); $("cerca").focus(); }
});
$("cerca").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); const t = $("risultati").trovati; if (t?.length === 1) scegliProdotto(t[0]); } });
$("annulla").addEventListener("click", () => {
  if (db.modifica) { db.modifica = null; db.bozza = bozzaVuota(); salva(); location.hash = "#registro"; return; }
  if (db.bozza?.inSospeso && !confirm("Svuotare il trattamento non ancora registrato?")) return;
  db.bozza = bozzaVuota(); salva(); esito(""); disegnaForm();
});

$("anno").addEventListener("change", disegnaRegistro);
$("filtro-luogo").addEventListener("change", disegnaRegistro);
$("elenco").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.correggi) correggi(b.dataset.correggi);
  if (b.dataset.elimina) elimina(b.dataset.elimina);
});
const esitoExport = (t) => { $("esporta-esito").textContent = t; };
$("scarica-csv").addEventListener("click", () => { scarica(nomeFile("csv"), esportaCSV(filtrati()), "text/csv;charset=utf-8"); esitoExport("File CSV scaricato (trattamenti mostrati qui sopra)."); });
$("scarica-json").addEventListener("click", () => { scarica(nomeFile("json"), esportaJSON({ ...db, trattamenti: filtrati() }), "application/json"); esitoExport("File JSON scaricato (trattamenti mostrati qui sopra)."); });
$("stampa").addEventListener("click", async () => { await report(); window.print(); });

$("appezzamento").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target; const a = {};
  for (const el of f.elements) if (el.name) a[el.name] = el.value.trim();
  if (!a.nome) return;
  const c = COLTURE.find(([n]) => n.toLowerCase() === (a.coltura || "").toLowerCase());
  if (c && !a.eppo) a.eppo = c[1];
  a.eppo = (a.eppo || "").toUpperCase();
  if (a.id) Object.assign(db.appezzamenti.find((x) => x.id === a.id) || {}, a);
  else db.appezzamenti.push({ ...a, id: nuovoId() });
  db.appezzamenti.sort((x, y) => x.nome.localeCompare(y.nome, "it"));
  salva(); caricaAppezzamento(); disegnaAppezzamenti();
  $("app-esito").textContent = "Salvato.";
});
$("annulla-app").addEventListener("click", () => caricaAppezzamento());
$("elenco-app").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.modapp) { caricaAppezzamento(db.appezzamenti.find((x) => x.id === b.dataset.modapp)); $("appezzamento").scrollIntoView(); }
  if (b.dataset.eliapp && confirm("Eliminare questo appezzamento? I trattamenti già registrati restano.")) {
    db.appezzamenti = db.appezzamenti.filter((x) => x.id !== b.dataset.eliapp); salva(); disegnaAppezzamenti();
  }
});

$("azienda").addEventListener("input", (ev) => { db.azienda = { ...db.azienda, [ev.target.name]: ev.target.value }; salva(); });
$("backup").addEventListener("click", () => {
  const { bozza: _b, modifica: _m, ...resto } = db;
  scarica(`backup-${nomeFile("json")}`, JSON.stringify({ ...resto, formato: FORMATO + ".backup", salvato: new Date().toISOString() }), "application/json");
  $("backup-esito").textContent = "Copia scaricata. Tienila in un posto sicuro.";
});
$("ripristina").addEventListener("change", async (ev) => {
  const file = ev.target.files[0]; if (!file) return;
  try {
    const testo = await file.text();
    if (!registrati().length && !db.catena.length) {
      const d = JSON.parse(testo);
      if (d.formato !== FORMATO + ".backup" || !Array.isArray(d.trattamenti)) throw new Error();
      db = { ...db, azienda: d.azienda || {}, appezzamenti: d.appezzamenti || [], trattamenti: d.trattamenti, catena: d.catena || [], recenti: d.recenti || [], carenze: d.carenze || {} };
      salva();
      $("backup-esito").textContent = `Ripristinati ${d.trattamenti.filter((t) => t.stato === "registrato").length} trattamenti e ${db.appezzamenti.length} appezzamenti.`;
    } else {
      const n = nuoviDaBackup(db, testo);
      for (const t of n.trattamenti) {
        db.trattamenti.push(t);
        if (t.stato === "registrato") await aggiungiEvento(db.catena, { tipo: "importazione", id: t.id, t: Date.now(), dati: contenuto(t), motivo: "ripristino da copia di sicurezza" });
      }
      db.appezzamenti.push(...n.appezzamenti);
      salva();
      $("backup-esito").textContent = `Aggiunti ${n.trattamenti.length} trattamenti e ${n.appezzamenti.length} appezzamenti che mancavano.`;
    }
    mostra();
  } catch { $("backup-esito").textContent = "Il file non è una copia di sicurezza del quaderno."; }
  ev.target.value = "";
});

/* storico: trattamenti degli anni passati da file */
let storico = null;
$("storico-modello").addEventListener("click", () => scarica("modello-storico-trattamenti.csv", modelloStorico(), "text/csv"));
$("storico-file").addEventListener("change", async (ev) => {
  const file = ev.target.files[0]; ev.target.value = ""; if (!file) return;
  const box = $("storico-anteprima"); box.classList.remove("nascosto");
  try {
    storico = leggiStorico(await file.text(), db.trattamenti, oggi());
    const { trattamenti: l, scartate, doppi } = storico;
    const date = l.map((t) => t.data).sort();
    const anni = [...new Set(date.map((d) => d.slice(0, 4)))];
    box.innerHTML = `<p><b>${l.length} ${l.length === 1 ? "trattamento" : "trattamenti"} da aggiungere</b>${l.length ? ` (${anni.join(", ")}, dal ${itData(date[0])} al ${itData(date.at(-1))})` : ""}.</p>`
      + (doppi ? `<p class="nota">${doppi} già presenti nel registro: saltati.</p>` : "")
      + (scartate.length ? `<p class="nota">Righe non lette: ${scartate.slice(0, 8).map((x) => `riga ${x.riga}, ${esc(x.motivo)}`).join("; ")}${scartate.length > 8 ? "…" : ""}.</p>` : "")
      + `<div class="fila">${l.length ? `<button class="btn oro" type="button" id="storico-conferma">Aggiungi al registro</button>` : ""}<button class="btn vuoto" type="button" id="storico-annulla">Annulla</button></div>`;
  } catch (e) {
    storico = null;
    box.innerHTML = `<p>${e.message === "colonne" ? "Nel file non trovo le colonne «Data» e «Prodotto» nella prima riga. Usa il modello o rinomina le colonne." : "Non riesco a leggere il file: salvalo da Excel come «CSV (delimitato dal separatore di elenco)» e riprova."}</p><div class="fila"><button class="btn vuoto" type="button" id="storico-annulla">Chiudi</button></div>`;
  }
});
$("storico-anteprima").addEventListener("click", async (ev) => {
  const box = $("storico-anteprima");
  if (ev.target.id === "storico-annulla") { storico = null; box.classList.add("nascosto"); return; }
  if (ev.target.id !== "storico-conferma" || !storico) return;
  ev.target.disabled = true;
  const adesso = Date.now();
  const luoghi = new Set(db.appezzamenti.map((a) => a.nome.toLowerCase()));
  for (const dati of storico.trattamenti) {
    const t = { id: nuovoId(), stato: "registrato", creato: adesso, registrato: adesso, origine: "storico", ...dati };
    db.trattamenti.push(t);
    await aggiungiEvento(db.catena, { tipo: "importazione", id: t.id, t: adesso, dati: contenuto(t), motivo: "trascrizione di trattamenti passati da file" });
    if (t.luogo && !luoghi.has(t.luogo.toLowerCase())) {
      luoghi.add(t.luogo.toLowerCase());
      db.appezzamenti.push({ id: nuovoId(), nome: t.luogo, superficie: t.superficie || "", coltura: t.coltura || "", eppo: t.eppo || "" });
    }
  }
  db.appezzamenti.sort((x, y) => x.nome.localeCompare(y.nome, "it"));
  const n = storico.trattamenti.length; storico = null;
  salva(); $("anno").value = "tutti"; disegnaRegistro();
  box.innerHTML = `<p><b>Aggiunti ${n} trattamenti al registro.</b> Li trovi scegliendo l'anno qui sopra.</p>`;
});

/* copia automatica cifrata (facoltativa) */
sincro = creaSincro({
  app: "georgica",
  esporta: () => { const { bozza: _b, modifica: _m, ...resto } = db; return { ...resto, formato: FORMATO + ".backup" }; },
  unisci: async (remoto) => {
    const r = await unisciRemoto(db, remoto);
    salva();
    if (r.nuovi || r.aggiornati || r.appezzamenti) mostra();
  }
});
montaConto($("conto"), sincro);
if (leggiConto()) $("conto-sezione").classList.remove("nascosto");
else servizioPronto().then((ok) => $("conto-sezione").classList.toggle("nascosto", !ok));
sincro.sincronizza();

addEventListener("hashchange", mostra);
$("benvenuto-dopo").addEventListener("click", () => { db.benvenutoVisto = true; salva(); disegnaForm(); });
mostra();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
