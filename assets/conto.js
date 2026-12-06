/* UTOPIA · conto: account facoltativo e copia automatica cifrata, uguale per tutti gli strumenti.
   I dati si cifrano sul telefono con una chiave che nasce da un codice di recupero: il server
   (Cloudflare, Unione Europea) riceve e conserva solo testo cifrato e non può leggerlo. */

const BASE = "/sincro";
const CHIAVE_LOCALE = "utopia.conto.v1";
const ITERAZIONI = 600_000;
const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford: niente I, L, O, U

const enc = new TextEncoder(), dec = new TextDecoder();
export const b64 = (u8) => { let s = ""; for (const x of u8) s += String.fromCharCode(x); return btoa(s); };
export const da64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const segnala = (nome, detail) => globalThis.dispatchEvent?.(new CustomEvent(nome, { detail }));
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");

/* ---------- crittografia ---------- */

/** Codice di recupero: 20 caratteri (100 bit), a gruppi di 4. */
export function generaCodice() {
  const v = crypto.getRandomValues(new Uint8Array(20));
  const s = [...v].map((x) => ALFABETO[x & 31]).join("");
  return s.match(/.{4}/g).join("-");
}
/** Accetta il codice scritto a mano: minuscole, spazi, O al posto di 0, I o L al posto di 1. */
export function pulisciCodice(s) {
  return String(s || "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1").replace(/[^0-9A-Z]/g, "");
}
export const codiceValido = (s) => { const c = pulisciCodice(s); return c.length === 20 && [...c].every((x) => ALFABETO.includes(x)); };

export const nuovoSale = () => b64(crypto.getRandomValues(new Uint8Array(16)));

/** Dal codice di recupero e dal sale alla chiave AES a 256 bit (byte grezzi). */
export async function derivaChiave(codice, sale, iterazioni = ITERAZIONI) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pulisciCodice(codice)), "PBKDF2", false, ["deriveBits"]);
  const bit = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: da64(sale), iterations: iterazioni }, base, 256);
  return new Uint8Array(bit);
}
/** Una prova che permette di riconoscere il codice giusto senza rivelare la chiave. */
export async function verificaDi(chiave) {
  return hex(await crypto.subtle.digest("SHA-256", new Uint8Array([...enc.encode("utopia.verifica|"), ...chiave])));
}

async function comprimi(u8) {
  if (typeof CompressionStream === "undefined") return null;
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
}
async function decomprimi(u8) {
  return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}
const chiaveAES = (raw, usi) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, usi);

/** Oggetto → testo cifrato «u1.z.<base64>». Il nome dell'app è legato al cifrato: un archivio non si scambia con un altro. */
export async function cifra(raw, oggetto, app) {
  const chiaro = enc.encode(JSON.stringify(oggetto));
  const z = await comprimi(chiaro);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(app) }, await chiaveAES(raw, ["encrypt"]), z || chiaro);
  const tutto = new Uint8Array(12 + ct.byteLength); tutto.set(iv); tutto.set(new Uint8Array(ct), 12);
  return `u1.${z ? "z" : "n"}.${b64(tutto)}`;
}
export async function decifra(raw, testo, app) {
  const [v, modo, corpo] = String(testo).split(".");
  if (v !== "u1" || !corpo) throw new Error("formato");
  const tutto = da64(corpo);
  const chiaro = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: tutto.slice(0, 12), additionalData: enc.encode(app) }, await chiaveAES(raw, ["decrypt"]), tutto.slice(12)));
  return JSON.parse(dec.decode(modo === "z" ? await decomprimi(chiaro) : chiaro));
}

/* ---------- stato su questo telefono ---------- */

export function leggiConto() {
  try { return JSON.parse(localStorage.getItem(CHIAVE_LOCALE) || "null"); } catch { return null; }
}
function scriviConto(c) {
  if (c) localStorage.setItem(CHIAVE_LOCALE, JSON.stringify(c)); else localStorage.removeItem(CHIAVE_LOCALE);
  segnala("utopia-conto");
}
const aggiorna = (modifica) => { const c = leggiConto(); if (c) scriviConto({ ...c, ...modifica(c) }); };

/* ---------- server ---------- */

export class ErroreServer extends Error {
  constructor(stato, dati) { super(dati?.errore || "Copia non riuscita: riprovo più tardi."); this.stato = stato; this.dati = dati; }
}
async function api(metodo, via, corpo) {
  const c = leggiConto();
  let r;
  try {
    r = await fetch(BASE + via + "/", {
      method: metodo,
      headers: { "content-type": "application/json", ...(c?.token ? { authorization: "Bearer " + c.token } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo)
    });
  } catch { throw new ErroreServer(0, { errore: "Sei senza rete: riprovo quando torna." }); }
  const dati = await r.json().catch(() => ({}));
  if (r.status === 401 && c?.token) aggiorna(() => ({ token: null }));
  if (!r.ok) throw new ErroreServer(r.status, dati);
  return dati;
}

/** true se il servizio è attivo (il server sa mandare le email). */
export async function servizioPronto() {
  try { const r = await fetch(BASE + "/stato/"); return r.ok && (await r.json()).pronto === true; } catch { return false; }
}
export const richiediCodice = (email) => api("POST", "/accesso", { email });
export async function entra(email, codice) {
  const r = await api("POST", "/verifica", { email, codice });
  const prima = leggiConto();
  // Stesso indirizzo: si tiene la chiave già nota. Indirizzo diverso: si riparte da zero.
  const stesso = prima?.email === email.trim().toLowerCase();
  scriviConto({ email: email.trim().toLowerCase(), token: r.token, chiave: stesso ? prima.chiave : null, profilo: r.profilo, versioni: stesso ? prima.versioni || {} : {}, inviati: stesso ? prima.inviati || {} : {}, ultima: stesso ? prima.ultima || {} : {} });
  return r;
}
/** Primo telefono: crea la chiave dal nuovo codice di recupero e la registra (solo sale e prova). */
export async function creaChiave(codice) {
  const sale = nuovoSale();
  const raw = await derivaChiave(codice, sale);
  const verifica = await verificaDi(raw);
  await api("PUT", "/io/chiave", { sale, verifica });
  aggiorna(() => ({ chiave: b64(raw), profilo: { sale, verifica } }));
}
/** Altro telefono: il codice di recupero apre la chiave. false se il codice è sbagliato. */
export async function apriChiave(codice) {
  let p = leggiConto()?.profilo;
  if (!p) p = (await api("GET", "/io")).profilo;
  if (!p) throw new Error("senza chiave");
  const raw = await derivaChiave(codice, p.sale);
  if (await verificaDi(raw) !== p.verifica) return false;
  aggiorna(() => ({ chiave: b64(raw), profilo: p }));
  return true;
}
export async function esci() {
  try { await api("POST", "/esci"); } catch { /* si esce comunque da questo telefono */ }
  scriviConto(null);
}
export async function eliminaConto() {
  await api("DELETE", "/io");
  scriviConto(null);
}

/* ---------- copia automatica ---------- */

/**
 * esporta(): l'oggetto da salvare. unisci(remoto): unisce l'archivio di un altro dispositivo nei dati locali
 * e li salva. La copia parte da sola qualche secondo dopo ogni salvataggio, all'apertura e quando torna la rete.
 */
export function creaSincro({ app, esporta, unisci, ritardo = 4000 }) {
  let timer = null, corsa = null, ancora = false;
  const stato = { fase: "spento", messaggio: "" };
  const avvisa = (fase, messaggio = "") => { Object.assign(stato, { fase, messaggio }); segnala("utopia-sincro", { app, ...stato }); };

  async function giro() {
    for (let tentativo = 0; tentativo < 3; tentativo++) {
      const c = leggiConto();
      if (!c?.token || !c.chiave) return avvisa("spento");
      const raw = da64(c.chiave);
      const nota = c.versioni?.[app] || 0;
      const remoto = await api("GET", `/archivio/${app}`);
      if (remoto.versione !== nota && remoto.dati) {
        await unisci(await decifra(raw, remoto.dati, app));
      }
      const dati = esporta();
      const imp = hex(await crypto.subtle.digest("SHA-256", enc.encode(JSON.stringify(dati))));
      if (remoto.versione && imp === c.inviati?.[app]) {
        aggiorna((x) => ({ versioni: { ...x.versioni, [app]: remoto.versione }, ultima: { ...x.ultima, [app]: Date.now() } }));
        return avvisa("ok");
      }
      try {
        const r = await api("PUT", `/archivio/${app}`, { dati: await cifra(raw, dati, app), versione_attesa: remoto.versione });
        aggiorna((x) => ({ versioni: { ...x.versioni, [app]: r.versione }, inviati: { ...x.inviati, [app]: imp }, ultima: { ...x.ultima, [app]: Date.now() } }));
        return avvisa("ok");
      } catch (e) {
        if (e.stato !== 409) throw e; // un altro telefono ha salvato nel frattempo: si riparte
      }
    }
    throw new ErroreServer(409, { errore: "Troppi salvataggi insieme da più telefoni. Riprovo tra poco." });
  }

  async function sincronizza() {
    if (corsa) { ancora = true; return corsa; }
    const c = leggiConto();
    if (!c?.token || !c.chiave) { avvisa("spento"); return; }
    avvisa("in-corso");
    corsa = giro().catch((e) => {
      if (e.stato === 401) avvisa("uscito", "Accesso scaduto: entra di nuovo per riprendere la copia.");
      else if (e.stato === 0) avvisa("offline", e.message);
      else if (e.message === "formato" || e.name === "OperationError") avvisa("errore", "L'archivio sul server non si apre con la chiave di questo telefono.");
      else avvisa("errore", e.message || "Copia non riuscita. Riprovo più tardi.");
    }).finally(() => {
      corsa = null;
      if (ancora) { ancora = false; pianifica(); }
    });
    return corsa;
  }

  function pianifica() {
    if (!leggiConto()?.chiave) return;
    clearTimeout(timer);
    timer = setTimeout(() => { timer = null; sincronizza(); }, ritardo);
  }

  if (typeof document !== "undefined") {
    addEventListener("online", () => sincronizza());
    // Se si chiude o si cambia app con una copia in attesa, la si manda subito invece di aspettare.
    const svuota = () => { if (timer) { clearTimeout(timer); timer = null; sincronizza(); } };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") sincronizza(); else svuota(); });
    addEventListener("pagehide", svuota);
  }
  return { app, stato, sincronizza, pianifica };
}

/* ---------- pannello ---------- */

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const quando = (t) => {
  if (!t) return "mai";
  const d = new Date(t), ora = d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? `oggi alle ${ora}` : `${d.toLocaleDateString("it-IT")} alle ${ora}`;
};

/** Disegna nel contenitore il pannello «Copia automatica»: email → codice → codice di recupero → attiva. */
export function montaConto(el, sincro, { cosa = "Il quaderno", frase = "" } = {}) {
  let fase = null, email = "", codiceNuovo = "", nota = "";
  const imposta = (f, n = "") => { fase = f; nota = n; disegna(); };
  const occupato = (b, si) => { if (b) { b.disabled = si; b.setAttribute("aria-busy", si ? "true" : "false"); } };

  function faseAttuale() {
    if (fase) return fase;
    const c = leggiConto();
    if (!c) return "email";
    if (!c.token) return "rientra";
    if (!c.chiave) return c.profilo ? "recupero" : "nuova";
    return "attivo";
  }

  function disegna() {
    const f = faseAttuale(), c = leggiConto();
    const msg = nota ? `<p class="nota conto-nota" role="status">${esc(nota)}</p>` : `<p class="nota conto-nota" role="status"></p>`;
    if (f === "email" || f === "rientra") {
      el.innerHTML = `<p>${f === "rientra" ? "L'accesso su questo telefono è scaduto. Entra di nuovo per riprendere la copia." : frase || `Facoltativa. ${cosa} viene cifrato su questo telefono e salvato sul nostro server in Europa: se cambi o perdi il telefono lo ritrovi. Nessuno, nemmeno noi, può leggerlo. Un solo account vale per tutti gli strumenti UTOPIA.`}</p>
        <form class="conto-form" data-azione="email" novalidate><label>La tua email<input type="email" name="email" autocomplete="email" inputmode="email" required value="${esc(email || c?.email || "")}"></label>
        <button class="btn" type="submit">Ricevi il codice</button></form>${msg}`;
    } else if (f === "codice") {
      el.innerHTML = `<p>Ti abbiamo scritto a <b>${esc(email)}</b>. Inserisci il codice di 6 cifre (guarda anche nella posta indesiderata).</p>
        <form class="conto-form" data-azione="codice" novalidate><label>Codice<input name="codice" inputmode="numeric" autocomplete="one-time-code" maxlength="7" pattern="[0-9 ]*" required></label>
        <button class="btn" type="submit">Entra</button></form>
        <p class="nota"><button type="button" class="link" data-azione="indietro">Cambia email</button> · <button type="button" class="link" data-azione="reinvia">Invia di nuovo</button></p>${msg}`;
    } else if (f === "nuova") {
      codiceNuovo ||= generaCodice();
      el.innerHTML = `<p><b>Il tuo codice di recupero.</b> Scrivilo su carta o salvalo dove tieni le cose importanti: serve per aprire i tuoi dati su un altro telefono, in tutti gli strumenti UTOPIA. Se lo perdi, nessuno può recuperare la copia (i dati su questo telefono restano).</p>
        <p class="conto-codice" translate="no">${esc(codiceNuovo)}</p>
        <div class="fila"><button type="button" class="btn vuoto" data-azione="copia">Copia il codice</button></div>
        <form class="conto-form" data-azione="attiva"><label class="spunta"><input type="checkbox" name="ok" required> L'ho scritto in un posto sicuro</label>
        <button class="btn" type="submit">Attiva la copia automatica</button></form>${msg}`;
    } else if (f === "recupero") {
      el.innerHTML = `<p>Questo account ha già una copia. Inserisci il codice di recupero che hai salvato quando l'hai attivata.</p>
        <form class="conto-form" data-azione="recupero" novalidate><label>Codice di recupero<input name="codice" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" required></label>
        <button class="btn" type="submit">Apri la copia</button></form>
        <p class="nota"><button type="button" class="link" data-azione="esci">Esci</button></p>${msg}`;
    } else if (!sincro) {
      // Pagina dell'account: nessuno strumento aperto, si mostra lo stato di tutti.
      const NOMI = [["mora", "Mora", "/attese/", "attese"], ["georgica", "Georgica", "/quaderno/", "quaderno"], ["augia", "Augia", "/rifiuti/", "rifiuti"]];
      el.innerHTML = `<p class="conto-attivo"><span class="pallino" aria-hidden="true"></span><span>Sei dentro come <b>${esc(c.email)}</b></span></p>
        <p>La copia automatica è attiva in tutti gli strumenti: parte da sola ogni volta che li apri e quando salvi qualcosa.</p>
        <ul class="conto-app">${NOMI.map(([k, n, u, i]) => `<li><a href="${u}"><img src="/assets/icone/${i}.svg" alt="" width="28" height="28">${n}</a><span>${c.ultima?.[k] ? "Ultima copia: " + quando(c.ultima[k]) : "Parte quando lo apri"}</span></li>`).join("")}</ul>
        ${msg}
        <div class="fila"><button type="button" class="btn vuoto" data-azione="esci">Esci da questo telefono</button></div>
        <details class="altri"><summary>Elimina l'account</summary><p class="nota">Cancella dal server l'account e le copie di tutti gli strumenti. I dati su questo telefono restano.</p><button type="button" class="btn vuoto" data-azione="elimina">Elimina account e copie</button></details>`;
    } else {
      const ultima = c?.ultima?.[sincro.app];
      const s = sincro.stato;
      const riga = s.fase === "in-corso" ? "Copia in corso…" : s.messaggio || `Ultima copia: ${quando(ultima)}.`;
      el.innerHTML = `<p class="conto-attivo"><span class="pallino ${s.fase === "errore" || s.fase === "offline" ? "fermo" : ""}" aria-hidden="true"></span><span>Copia automatica attiva per <b>${esc(c.email)}</b></span></p>
        <p class="nota conto-nota" role="status">${esc(nota || riga)}</p>
        <div class="fila"><button type="button" class="btn vuoto" data-azione="ora">Copia ora</button><button type="button" class="btn vuoto" data-azione="esci">Esci da questo telefono</button></div>
        <details class="altri"><summary>Elimina l'account</summary><p class="nota">Cancella dal server l'account e le copie di tutti gli strumenti. I dati su questo telefono restano.</p><button type="button" class="btn vuoto" data-azione="elimina">Elimina account e copie</button></details>`;
    }
  }

  el.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const form = ev.target, b = form.querySelector("button[type=submit]"), azione = form.dataset.azione;
    occupato(b, true);
    try {
      if (azione === "email") {
        email = form.email.value.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) return imposta(fase, "Scrivi un indirizzo email valido.");
        await richiediCodice(email);
        imposta("codice");
      } else if (azione === "codice") {
        await entra(email, form.codice.value);
        fase = null;
        if (leggiConto()?.chiave) { imposta(null, "Bentornato: copia ripresa."); sincro?.sincronizza(); }
        else imposta(null);
      } else if (azione === "attiva") {
        if (!form.ok.checked) return imposta("nuova", "Prima salva il codice di recupero.");
        await creaChiave(codiceNuovo);
        codiceNuovo = "";
        imposta(null, "Copia automatica attiva.");
        await sincro?.sincronizza();
      } else if (azione === "recupero") {
        if (!codiceValido(form.codice.value)) return imposta("recupero", "Il codice ha 20 caratteri, lettere e numeri.");
        if (!(await apriChiave(form.codice.value))) return imposta("recupero", "Codice di recupero sbagliato.");
        imposta(null, sincro ? "Copia aperta: unisco i dati." : "Copia aperta: apri uno strumento e i tuoi dati arrivano da soli.");
        await sincro?.sincronizza();
      }
    } catch (e) {
      if (azione === "attiva" && e.stato === 409) return imposta(null, "Questo account ha già una chiave: inserisci il tuo codice di recupero.");
      imposta(fase, e.message || "Qualcosa non ha funzionato. Riprova.");
    } finally { occupato(b, false); }
  });

  el.addEventListener("click", async (ev) => {
    const b = ev.target.closest("button[data-azione]"); if (!b) return;
    const azione = b.dataset.azione;
    try {
      if (azione === "indietro") imposta("email");
      else if (azione === "reinvia") { occupato(b, true); await richiediCodice(email); imposta("codice", "Codice inviato di nuovo."); }
      else if (azione === "copia") { await navigator.clipboard.writeText(codiceNuovo); imposta("nuova", "Codice copiato."); }
      else if (azione === "ora") { nota = ""; await sincro?.sincronizza(); }
      else if (azione === "esci") {
        if (!confirm("Uscire su questo telefono? I dati restano qui; la copia automatica si ferma.")) return;
        await esci(); imposta(null, "Sei uscito. I dati restano su questo telefono.");
      } else if (azione === "elimina") {
        if (!confirm("Eliminare l'account e tutte le copie sul server? Non si può annullare. I dati su questo telefono restano.")) return;
        occupato(b, true); await eliminaConto(); imposta(null, "Account e copie eliminati dal server.");
      }
    } catch (e) { imposta(fase, e.message || "Qualcosa non ha funzionato. Riprova."); }
    finally { occupato(b, false); }
  });

  addEventListener("utopia-sincro", () => { if (faseAttuale() === "attivo") { nota = ""; disegna(); } });
  addEventListener("utopia-conto", () => { if (!fase) disegna(); });
  disegna();
}
