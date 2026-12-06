/* UTOPIA · Augia (assistente rifiuti RENTRI) — l'app. Dati nel browser (localStorage); la copia automatica, se attivata, li salva cifrati. Nessun invio a RENTRI. */
import {
  FORMATO, STATI, HP, PROVENIENZE, DESTINAZIONI, cercaEER, voceSpecchio, capitolo, normalizzaCodice, indice,
  scadenzaAnnotazione, giorniTra, prossimoNumero, giacenze, carichiAperti, scadenzaDeposito, obblighi, campiRegistro, itData, esportaCSV, unisciRemoto, numeriDoppi
} from "./norme.js";
import { creaSincro, montaConto, servizioPronto, leggiConto } from "../assets/conto.js";

const CHIAVE = "utopia.rifiuti.v1";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nuovoId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const oggi = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const num = (x) => Number(String(x ?? "").replace(",", "."));
const fmt = (n) => (Number.isFinite(n) ? n.toLocaleString("it-IT", { maximumFractionDigits: 3 }) : "");
const opzioni = (lista, vuota) => (vuota ? `<option value="">${vuota}</option>` : "") + lista.map(([k, n]) => `<option value="${k}">${esc(k + " – " + n)}</option>`).join("");

/* ---------- archivio ---------- */
let db = { profilo: { attivita: "artigianale", criterio: "temporale" }, rifiuti: [], movimenti: [] };
try { const s = JSON.parse(localStorage.getItem(CHIAVE) || "{}"); db = { ...db, ...s, profilo: { ...db.profilo, ...(s.profilo || {}) } }; } catch { /* archivio nuovo */ }
let sincro = null;
function salva() {
  try { localStorage.setItem(CHIAVE, JSON.stringify(db)); sincro?.pianifica(); return true; }
  catch { alert("Memoria del browser piena o bloccata: i dati non sono stati salvati."); return false; }
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});

let eer = [];
let idx = new Map();
const pronto = fetch("/rifiuti/eer.json").then((r) => r.json()).then((d) => { eer = d.voci; idx = indice(eer); }).catch(() => {});

/* ---------- inizia: obblighi ---------- */
const PROVENIENZA_DA = { agricola: "8", edilizia: "9", industriale: "10", artigianale: "11", commerciale: "12", servizi: "13", rifiuti: "14", sanitaria: "15" };
function profiloObblighi() {
  const p = db.profilo;
  return obblighi({ attivita: p.attivita, dipendenti: num(p.dipendenti) || 0, pericolosi: p.pericolosi !== "no", trasporta: p.attivita === "rifiuti", agricoloPiccolo: Boolean(p.agricoloPiccolo) });
}
function disegnaInizia() {
  const f = $("profilo"); const p = db.profilo;
  for (const el of f.elements) if (el.name) el.type === "checkbox" ? (el.checked = Boolean(p[el.name])) : (el.value = p[el.name] ?? "");
  f.querySelector(".per-agricola").classList.toggle("nascosto", p.attivita !== "agricola");
  const o = profiloObblighi();
  const dubbio = p.pericolosi === "" || p.pericolosi === undefined;
  $("esito-obblighi").innerHTML = `
    <p class="avviso ${o.registro ? "" : "ok"}"><b>${o.registro ? "Probabilmente devi tenere il registro di carico e scarico" : "Probabilmente non devi tenere il registro"}${o.iscrizione ? " ed essere iscritto al RENTRI" : ""}.</b></p>
    <ul class="punti">${o.motivi.map((m) => `<li>${esc(m)}</li>`).join("")}${dubbio ? "<li>Non sai se produci rifiuti pericolosi? Descrivi i tuoi rifiuti nella scheda «I miei rifiuti»: l'assistente te lo dice per ciascuno. Intanto il calcolo li considera presenti.</li>" : ""}${o.iscrizione && p.iscritto ? "<li>Sei già iscritto: bene. Ricorda il contributo annuo entro il 30 aprile.</li>" : ""}</ul>
    <p class="nota">È una prima indicazione basata sull'art. 190 del D.Lgs. 152/2006: per i casi particolari (più sedi, conto terzi, attività miste) verifica con la tua associazione o un consulente.</p>`;
}

/* ---------- rifiuti ---------- */
function disegnaRifiuti() {
  const g = giacenze(db.movimenti);
  $("elenco-rifiuti").innerHTML = db.rifiuti.length ? db.rifiuti.map((r) => `<li>
    <span><b>${esc(r.nome)}</b> · ${esc(r.codice)}${r.pericoloso ? '<span class="periglio">*</span>' : ""}</span><span class="destra">${g[r.id] ? fmt(g[r.id].quantita) + " " + esc(r.unita) : ""}</span>
    <span class="riga2">${esc(r.descrizioneEER || "")}</span>
    <span class="riga2"><button type="button" data-modifica="${r.id}">Modifica</button> · <button type="button" data-elimina="${r.id}">Elimina</button></span></li>`).join("")
    : `<li><span class="riga2">Ancora nessun rifiuto. Descrivilo qui sotto: basta scrivere cos'è.</span></li>`;
}
function cercaCodice() {
  const q = $("cerca-eer").value;
  const r = q.trim().length < 2 ? [] : cercaEER(eer, q, 10);
  $("risultati-eer").innerHTML = q.trim().length < 2 ? "" : r.length ? r.map((x, i) =>
    `<li><button type="button" data-eer="${i}"><b>${esc(x.codice)}${x.pericoloso ? '<span class="periglio">*</span>' : ""}</b> ${esc(x.descrizione)}<small>${x.pericoloso ? "Pericoloso" : "Non pericoloso"}${x.perche === "parole" ? " · suggerito per le parole che hai scritto" : ""}</small></button></li>`).join("")
    : `<li><small>Nessun codice trovato. Prova con altre parole (il materiale, da dove viene) o scrivi il codice.</small></li>`;
  $("risultati-eer").trovati = r;
}
function scegliCodice(x) {
  const f = $("rifiuto");
  f.elements.codice.value = x.codice;
  if (!f.elements.nome.value) f.elements.nome.value = $("cerca-eer").value.replace(/^\w/, (c) => c.toUpperCase());
  if (x.stato) f.elements.stato.value = x.stato;
  $("risultati-eer").innerHTML = "";
  schedaCodice();
}
function schedaCodice() {
  const f = $("rifiuto");
  const codice = normalizzaCodice(f.elements.codice.value);
  const v = idx.get(codice);
  $("hp").classList.toggle("nascosto", !v?.[2]);
  if (!f.elements.codice.value) { $("scheda-eer").innerHTML = ""; return; }
  if (!v) { $("scheda-eer").innerHTML = `<p class="avviso">${codice ? "Codice non presente nell'elenco europeo dei rifiuti." : "Il codice EER ha sei cifre, ad esempio 15 01 01."}</p>`; return; }
  const [cap, sotto] = capitolo(eer, codice);
  const specchio = voceSpecchio(eer, codice);
  const gemello = specchio && idx.get(specchio);
  $("scheda-eer").innerHTML = `<p class="avviso ${v[2] ? "" : "ok"}"><b>${esc(codice)}${v[2] ? "*" : ""} · ${v[2] ? "rifiuto pericoloso" : "rifiuto non pericoloso"}</b><br>${esc(v[1])}<br><small class="nota">${esc(cap)} › ${esc(sotto)}</small></p>
    ${gemello ? `<p class="avviso">Codice «a specchio»: esiste anche ${esc(specchio)}${gemello[2] ? "*" : ""} (${gemello[2] ? "pericoloso" : "non pericoloso"}). Quale usare dipende da cosa contiene il rifiuto: guarda la scheda di sicurezza dei prodotti usati o fai fare un'analisi.</p>` : ""}
    ${codice.endsWith("99") ? `<p class="avviso">I codici che finiscono in 99 vanno usati solo se nessun altro descrive il rifiuto, e serve sempre la descrizione.</p>` : ""}`;
}
function caricaRifiuto(r = {}) {
  const f = $("rifiuto");
  for (const el of f.elements) if (el.name) el.value = r[el.name] ?? "";
  if (!r.id) { f.elements.unita.value = "kg"; f.elements.stato.value = "S"; f.elements.provenienza.value = PROVENIENZA_DA[db.profilo.attivita] || "11"; }
  for (const c of $("hp-scelte").querySelectorAll("input")) c.checked = (r.hp || []).includes(c.value);
  $("titolo-rifiuto").textContent = r.id ? "Modifica rifiuto" : "Descrivi un rifiuto";
  $("annulla-rifiuto").classList.toggle("nascosto", !r.id);
  $("cerca-eer").value = ""; $("risultati-eer").innerHTML = "";
  schedaCodice();
}

/* ---------- registro ---------- */
let tipoMov = "carico";
const rifiutoDi = (id) => db.rifiuti.find((r) => r.id === id) || {};
function disegnaFormMov() {
  const f = $("movimento");
  f.elements.tipo.value = tipoMov;
  for (const b of document.querySelectorAll("[data-tipo]")) b.setAttribute("aria-pressed", String(b.dataset.tipo === tipoMov));
  for (const el of f.querySelectorAll(".solo-carico")) el.classList.toggle("nascosto", tipoMov !== "carico");
  for (const el of f.querySelectorAll(".solo-scarico")) el.classList.toggle("nascosto", tipoMov !== "scarico");
  $("etichetta-data").textContent = tipoMov === "carico" ? "Data di produzione" : "Data di uscita";
  $("salva-mov").textContent = tipoMov === "carico" ? "Annota il carico" : "Annota lo scarico";
  const scelto = f.elements.rifiuto.value;
  f.elements.rifiuto.innerHTML = db.rifiuti.length ? db.rifiuti.map((r) => `<option value="${r.id}">${esc(r.nome)} (${esc(r.codice)}${r.pericoloso ? "*" : ""})</option>`).join("") : `<option value="">Prima descrivi un rifiuto in «I miei rifiuti»</option>`;
  if (scelto && db.rifiuti.some((r) => r.id === scelto)) f.elements.rifiuto.value = scelto;
  if (!f.elements.data.value) f.elements.data.value = oggi();
  suggerisciScarico();
}
function suggerisciScarico() {
  const f = $("movimento");
  if (tipoMov !== "scarico") return;
  const r = rifiutoDi(f.elements.rifiuto.value);
  const aperti = carichiAperti(db.movimenti, r.id);
  f.elements.riferimenti.value = aperti.map((c) => `${c.numero}/${c.anno}`).join(", ");
  const tot = aperti.reduce((s, c) => s + c.resto, 0);
  if (tot && !f.elements.quantita.value) f.elements.quantita.value = fmt(tot);
  if (!f.elements.trasportatore.value) f.elements.trasportatore.value = r.trasportatore || "";
  if (!f.elements.impianto.value) f.elements.impianto.value = r.impianto || "";
  if (!f.elements.dataTrasporto.value) f.elements.dataTrasporto.value = f.elements.data.value;
}

function disegnaRegistro() {
  disegnaFormMov();
  const anni = [...new Set(db.movimenti.map((m) => m.anno))].sort((a, b) => b - a);
  const annoOra = new Date().getFullYear();
  if (!anni.includes(annoOra)) anni.unshift(annoOra);
  const sel = Number($("anno").value) || annoOra;
  const doppi = numeriDoppi(db.movimenti);
  $("doppi-avviso").classList.toggle("nascosto", !doppi.length);
  $("doppi-avviso").textContent = doppi.length ? `Attenzione: il numero ${doppi.join(", ")} è usato da più movimenti, forse registrati su due telefoni senza rete. Annulla quello sbagliato e annotalo di nuovo: prenderà un numero nuovo.` : "";
  $("anno").innerHTML = anni.map((a) => `<option ${a === sel ? "selected" : ""}>${a}</option>`).join("");
  const g = giacenze(db.movimenti);
  $("giacenze").innerHTML = db.rifiuti.filter((r) => g[r.id]?.quantita > 0).map((r) => {
    const scad = scadenzaDeposito(g[r.id].dal, db.profilo.criterio);
    const giorni = giorniTra(oggi(), scad);
    return `<div><span class="etichetta">${esc(r.nome)}</span><b>${fmt(g[r.id].quantita)} ${esc(r.unita)}</b><small class="${giorni < 15 ? "rossa" : ""}">in deposito dal ${itData(g[r.id].dal)} · esce entro il ${itData(scad)}</small></div>`;
  }).join("");
  const lista = db.movimenti.filter((m) => m.anno === sel).sort((a, b) => b.numero - a.numero);
  $("elenco-mov").innerHTML = lista.length ? lista.map((m) => {
    const r = rifiutoDi(m.rifiuto);
    const entro = scadenzaAnnotazione(m.data);
    const tardi = !m.annotato && !m.annullato && entro < oggi();
    return `<li class="${m.annullato ? "annullato" : ""}">
      <span><b>${m.numero}/${m.anno}</b> · ${m.tipo === "carico" ? "Carico" : "Scarico"} · ${esc(r.nome || "rifiuto eliminato")}</span><span class="destra">${fmt(num(m.quantita))} ${esc(r.unita || "")}</span>
      <span class="riga2">${itData(m.data)} · ${esc(r.codice || "")}${r.pericoloso ? "*" : ""}${m.fir ? " · FIR " + esc(m.fir) : ""}${m.riferimenti ? " · carichi " + esc(m.riferimenti) : ""}</span>
      <span class="riga2">${m.annullato ? "Annullato" : m.annotato ? '<span class="fatto">Riportato su RENTRI</span>' : `<span class="${tardi ? "ritardo" : ""}">Da riportare su RENTRI entro il ${itData(entro)}</span>`}</span>
      ${m.annullato ? "" : `<span class="riga2"><button type="button" data-campi="${m.id}">Cosa scrivere su RENTRI</button> · <button type="button" data-annotato="${m.id}">${m.annotato ? "Segna da fare" : "Segna fatto"}</button> · <button type="button" data-annulla="${m.id}">Annulla</button></span>`}
      <div class="campi nascosto" id="campi-${m.id}"></div></li>`;
  }).join("") : `<li><span class="riga2">Nessun movimento nel ${sel}.</span></li>`;
}
function mostraCampi(id) {
  const box = $("campi-" + id); const m = db.movimenti.find((x) => x.id === id);
  if (!box || !m) return;
  if (!box.classList.contains("nascosto")) { box.classList.add("nascosto"); return; }
  const r = rifiutoDi(m.rifiuto);
  box.innerHTML = `<table><tbody>${campiRegistro(m, { ...r, destinazione: r.destinazione }).map(([k, v]) => `<tr><th>${esc(k)}</th><td><button type="button" data-copia="${esc(v)}" title="Copia">${esc(v)}</button></td></tr>`).join("")}</tbody></table>
    <p class="nota">Tocca un valore per copiarlo. Sul portale RENTRI o nel tuo gestionale il registro ha gli stessi numeri di campo.${m.tipo === "scarico" && !m.fir ? " Manca il numero del FIR: aggiungilo quando hai il formulario." : ""}</p>`;
  box.classList.remove("nascosto");
}

/* ---------- scadenze ---------- */
function scadenze() {
  const out = [];
  const o = profiloObblighi(); const p = db.profilo;
  if (o.iscrizione && !p.iscritto) out.push({ data: o.scadenza, titolo: "Iscrizione al RENTRI", testo: "Per la tua fascia il termine è passato: iscriviti subito sul portale RENTRI." });
  if (o.iscrizione) {
    const anno = new Date().getFullYear();
    const aprile = `${anno}-04-30` >= oggi() ? `${anno}-04-30` : `${anno + 1}-04-30`;
    out.push({ data: aprile, titolo: "Contributo annuo RENTRI", testo: "Da pagare entro il 30 aprile dal portale RENTRI." });
  }
  for (const m of db.movimenti.filter((x) => !x.annotato && !x.annullato)) {
    const r = rifiutoDi(m.rifiuto);
    out.push({ data: scadenzaAnnotazione(m.data), titolo: `Riporta su RENTRI ${m.tipo === "carico" ? "il carico" : "lo scarico"} ${m.numero}/${m.anno}`, testo: `${r.nome || ""} ${r.codice || ""}, ${fmt(num(m.quantita))} ${r.unita || ""} del ${itData(m.data)}.`, id: m.id });
  }
  const g = giacenze(db.movimenti);
  for (const r of db.rifiuti) if (g[r.id]?.quantita > 0) out.push({ data: scadenzaDeposito(g[r.id].dal, p.criterio), titolo: `Fai uscire: ${r.nome}`, testo: `${fmt(g[r.id].quantita)} ${r.unita} in deposito dal ${itData(g[r.id].dal)}. Termine del deposito temporaneo (art. 185-bis).` });
  return out.sort((a, b) => a.data.localeCompare(b.data));
}
function disegnaScadenze() {
  $("criterio").value = db.profilo.criterio || "temporale";
  const s = scadenze();
  $("elenco-scadenze").innerHTML = s.length ? s.map((x) => {
    const giorni = giorniTra(oggi(), x.data);
    const quando = giorni < 0 ? `scaduta da ${-giorni} ${giorni === -1 ? "giorno" : "giorni"}` : giorni === 0 ? "oggi" : giorni === 1 ? "domani" : `tra ${giorni} giorni`;
    return `<li class="${giorni <= 3 ? "urgente" : ""}"><b>${esc(x.titolo)}</b>entro il ${itData(x.data)} · <span class="${giorni < 0 ? "periglio" : ""}">${quando}</span><br><small>${esc(x.testo)}</small></li>`;
  }).join("") : `<li class="ok"><b>Niente in scadenza</b><small>Quando annoti carichi e scarichi, qui compaiono i termini.</small></li>`;
}
function calendario() {
  const s = scadenze().filter((x) => x.data >= oggi());
  if (!s.length) return;
  const d = (x) => x.replace(/-/g, "");
  const testo = (x) => x.replace(/[\\;,]/g, (c) => "\\" + c).replace(/\n/g, "\\n");
  const adesso = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const righe = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UTOPIA//Augia//IT", "CALSCALE:GREGORIAN"];
  s.forEach((x, i) => {
    const fine = new Date(x.data + "T12:00:00"); fine.setDate(fine.getDate() + 1);
    righe.push("BEGIN:VEVENT", `UID:utopia-rifiuti-${d(x.data)}-${i}-${(x.id || x.titolo).replace(/\W/g, "").slice(0, 24)}@utopia.dgrm.studio`, `DTSTAMP:${adesso}`,
      `DTSTART;VALUE=DATE:${d(x.data)}`, `DTEND;VALUE=DATE:${fine.toISOString().slice(0, 10).replace(/-/g, "")}`,
      `SUMMARY:${testo(x.titolo)}`, `DESCRIPTION:${testo(x.testo)}`,
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${testo(x.titolo)}`, "TRIGGER:-P2D", "END:VALARM", "END:VEVENT");
  });
  righe.push("END:VCALENDAR");
  scarica("scadenze-rifiuti.ics", righe.join("\r\n"), "text/calendar");
}

/* ---------- file ---------- */
function scarica(nome, testo, tipo) {
  const url = URL.createObjectURL(new Blob([testo], { type: tipo }));
  const a = document.createElement("a"); a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* ---------- navigazione ---------- */
const VISTE = ["inizia", "rifiuti", "registro", "scadenze", "info"];
function mostra() {
  const h = location.hash.slice(1);
  const vista = VISTE.includes(h) ? h : (db.rifiuti.length ? "registro" : "inizia");
  for (const s of document.querySelectorAll("section")) s.classList.toggle("nascosto", s.id !== "v-" + vista);
  for (const a of document.querySelectorAll(".schede a")) a.toggleAttribute("aria-current", false), a.dataset.v === vista && a.setAttribute("aria-current", "page");
  if (vista === "inizia") disegnaInizia();
  if (vista === "rifiuti") { disegnaRifiuti(); schedaCodice(); }
  if (vista === "registro") disegnaRegistro();
  if (vista === "scadenze") disegnaScadenze();
}

/* ---------- eventi ---------- */
$("stato").innerHTML = opzioni(STATI);
$("provenienza").innerHTML = opzioni(PROVENIENZE);
$("destinazione").innerHTML = opzioni(DESTINAZIONI, "Non so");
$("mov-destinazione").innerHTML = opzioni(DESTINAZIONI, "Quella del rifiuto");
$("hp-scelte").innerHTML = HP.map(([k, n]) => `<label class="check"><input type="checkbox" value="${k}"> ${k} ${esc(n)}</label>`).join("");
caricaRifiuto();

$("profilo").addEventListener("input", (ev) => {
  const el = ev.target; if (!el.name) return;
  db.profilo = { ...db.profilo, [el.name]: el.type === "checkbox" ? el.checked : el.value };
  salva(); disegnaInizia();
});

$("cerca-eer").addEventListener("input", () => pronto.then(cercaCodice));
$("cerca-eer").addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); const t = $("risultati-eer").trovati; if (t?.length) scegliCodice(t[0]); } });
$("risultati-eer").addEventListener("click", (ev) => { const b = ev.target.closest("[data-eer]"); if (b) scegliCodice($("risultati-eer").trovati[Number(b.dataset.eer)]); });
$("rifiuto").elements.codice.addEventListener("input", schedaCodice);
$("rifiuto").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target; const r = {};
  for (const el of f.elements) if (el.name) r[el.name] = el.value.trim();
  r.codice = normalizzaCodice(r.codice);
  const v = idx.get(r.codice);
  if (!v) { $("rifiuto-esito").textContent = "Il codice EER non è valido: cercalo descrivendo il rifiuto."; return; }
  if (r.codice.endsWith("99") && !r.descrizione) { $("rifiuto-esito").textContent = "Per i codici che finiscono in 99 serve la descrizione."; return; }
  r.pericoloso = v[2]; r.descrizioneEER = v[1];
  r.hp = v[2] ? [...$("hp-scelte").querySelectorAll("input:checked")].map((c) => c.value) : [];
  if (r.id) Object.assign(db.rifiuti.find((x) => x.id === r.id) || {}, r);
  else db.rifiuti.push({ ...r, id: nuovoId() });
  if (v[2] && db.profilo.pericolosi !== "si") db.profilo.pericolosi = "si";
  salva(); caricaRifiuto(); disegnaRifiuti();
  $("rifiuto-esito").textContent = `Salvato.${v[2] && !r.hp.length ? " Ricordati di aggiungere le caratteristiche di pericolo quando le sai." : ""}`;
});
$("annulla-rifiuto").addEventListener("click", () => caricaRifiuto());
$("elenco-rifiuti").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.modifica) { caricaRifiuto(db.rifiuti.find((x) => x.id === b.dataset.modifica)); $("rifiuto").scrollIntoView(); }
  if (b.dataset.elimina) {
    if (db.movimenti.some((m) => m.rifiuto === b.dataset.elimina && !m.annullato)) { alert("Questo rifiuto ha movimenti nel registro: non si può eliminare."); return; }
    if (confirm("Eliminare questo rifiuto?")) { db.rifiuti = db.rifiuti.filter((x) => x.id !== b.dataset.elimina); salva(); disegnaRifiuti(); }
  }
});

for (const b of document.querySelectorAll("[data-tipo]")) b.addEventListener("click", () => { tipoMov = b.dataset.tipo; const f = $("movimento"); for (const k of ["quantita", "riferimenti", "fir", "trasportatore", "impianto", "dataTrasporto"]) f.elements[k].value = ""; disegnaFormMov(); });
$("movimento").elements.rifiuto.addEventListener("change", () => { const f = $("movimento"); for (const k of ["quantita", "trasportatore", "impianto"]) f.elements[k].value = ""; suggerisciScarico(); });
$("movimento").addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const r = rifiutoDi(f.elements.rifiuto.value);
  const q = num(f.elements.quantita.value);
  if (!r.id) { $("mov-esito").textContent = "Prima descrivi il rifiuto in «I miei rifiuti»."; return; }
  if (!(q > 0)) { $("mov-esito").textContent = "Scrivi la quantità (anche stimata)."; return; }
  const data = f.elements.data.value || oggi();
  if (data > oggi()) { $("mov-esito").textContent = "La data è nel futuro."; return; }
  if (tipoMov === "scarico") {
    const disp = giacenze(db.movimenti)[r.id]?.quantita || 0;
    if (q > disp + 1e-9 && !confirm(`In deposito risultano ${fmt(disp)} ${r.unita}: scarichi comunque ${fmt(q)}? (Può capitare se la quantità caricata era stimata.)`)) return;
  }
  const anno = Number(data.slice(0, 4));
  const m = {
    id: nuovoId(), tipo: tipoMov, anno, numero: prossimoNumero(db.movimenti, anno), data, rifiuto: r.id, quantita: q, creato: Date.now(), annotato: false,
    ...(tipoMov === "carico" ? { fuoriSede: f.elements.fuoriSede.checked } : {
      riferimenti: f.elements.riferimenti.value.trim(), fir: f.elements.fir.value.trim(), dataTrasporto: f.elements.dataTrasporto.value,
      destinazione: f.elements.destinazione.value || r.destinazione || "", trasportatore: f.elements.trasportatore.value.trim(), impianto: f.elements.impianto.value.trim()
    })
  };
  db.movimenti.push(m);
  if (salva()) {
    $("mov-esito").textContent = `Annotato come n. ${m.numero}/${m.anno}. Riportalo su RENTRI entro il ${itData(scadenzaAnnotazione(data))}.`;
    for (const k of ["quantita", "riferimenti", "fir", "trasportatore", "impianto", "dataTrasporto"]) f.elements[k].value = "";
    f.elements.fuoriSede.checked = false;
    disegnaRegistro();
  }
});
$("anno").addEventListener("change", disegnaRegistro);
$("elenco-mov").addEventListener("click", async (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.campi) mostraCampi(b.dataset.campi);
  if (b.dataset.copia !== undefined) {
    try { await navigator.clipboard.writeText(b.dataset.copia); $("registro-esito").textContent = `Copiato: ${b.dataset.copia}`; } catch { $("registro-esito").textContent = "Copia non riuscita: seleziona il testo a mano."; }
    return;
  }
  const m = db.movimenti.find((x) => x.id === (b.dataset.annotato || b.dataset.annulla)); if (!m) return;
  if (b.dataset.annotato) { m.annotato = !m.annotato; m.dataRegistrazione = m.annotato ? oggi() : ""; }
  if (b.dataset.annulla) {
    if (!confirm(`Annullare il movimento ${m.numero}/${m.anno}? Il numero resta occupato.${m.annotato ? " Su RENTRI devi fare una rettifica di annullamento." : ""}`)) return;
    m.annullato = true;
  }
  salva(); disegnaRegistro();
});
$("scarica-csv").addEventListener("click", () => { scarica(`registro-rifiuti-${oggi()}.csv`, esportaCSV(db.movimenti, db.rifiuti), "text/csv;charset=utf-8"); $("registro-esito").textContent = "File CSV scaricato."; });
$("backup").addEventListener("click", () => { scarica(`backup-rifiuti-${oggi()}.json`, JSON.stringify({ formato: FORMATO + ".backup", salvato: new Date().toISOString(), ...db }), "application/json"); $("registro-esito").textContent = "Copia scaricata: tienila al sicuro."; });
$("ripristina").addEventListener("change", async (ev) => {
  const file = ev.target.files[0]; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.formato !== FORMATO + ".backup" || !Array.isArray(d.movimenti) || !Array.isArray(d.rifiuti)) throw new Error();
    if (db.movimenti.length && !confirm("Sostituire i dati di questo dispositivo con quelli della copia?")) return;
    db = { profilo: { ...db.profilo, ...(d.profilo || {}) }, rifiuti: d.rifiuti, movimenti: d.movimenti };
    salva(); mostra();
    $("registro-esito").textContent = `Ripristinati ${d.rifiuti.length} rifiuti e ${d.movimenti.length} movimenti.`;
  } catch { $("registro-esito").textContent = "Il file non è una copia di sicurezza dell'assistente rifiuti."; }
  ev.target.value = "";
});
$("criterio").addEventListener("change", (ev) => { db.profilo.criterio = ev.target.value; salva(); disegnaScadenze(); });
$("calendario").addEventListener("click", calendario);

/* copia automatica cifrata (facoltativa) */
sincro = creaSincro({
  app: "augia",
  esporta: () => ({ formato: FORMATO + ".backup", ...db }),
  unisci: async (remoto) => { const r = unisciRemoto(db, remoto); salva(); if (r.rifiuti || r.movimenti) mostra(); }
});
montaConto($("conto"), sincro, { cosa: "Il registro dei rifiuti" });
if (leggiConto()) $("conto-sezione").classList.remove("nascosto");
else servizioPronto().then((ok) => $("conto-sezione").classList.toggle("nascosto", !ok));
sincro.sincronizza();

addEventListener("hashchange", mostra);
pronto.then(mostra);
mostra();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
