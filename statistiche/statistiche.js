/* UTOPIA · pagina riservata delle statistiche. Entra solo l'indirizzo impostato sul server. */
const K = "utopia.statistiche.v1";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const n = (x) => Number(x || 0).toLocaleString("it-IT");
let token = localStorage.getItem(K), email = "", dati = null;

async function api(metodo, via, corpo) {
  const r = await fetch("/sincro" + via + "/", { method: metodo, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: corpo && JSON.stringify(corpo) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.errore || "Errore " + r.status); e.stato = r.status; throw e; }
  return d;
}
const mostraEntra = (nota = "") => { $("entra").classList.remove("nascosto"); $("dati").classList.add("nascosto"); $("entra-nota").textContent = nota; };

$("f-email").addEventListener("submit", async (ev) => {
  ev.preventDefault(); email = ev.target.email.value.trim().toLowerCase();
  try { await api("POST", "/accesso", { email }); $("f-email").classList.add("nascosto"); $("f-codice").classList.remove("nascosto"); $("entra-nota").textContent = "Codice inviato a " + email + "."; }
  catch (e) { $("entra-nota").textContent = e.message; }
});
$("f-codice").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  try { const r = await api("POST", "/verifica", { email, codice: ev.target.codice.value }); token = r.token; localStorage.setItem(K, token); carica(); }
  catch (e) { $("entra-nota").textContent = e.message; }
});
$("esci").addEventListener("click", async () => { try { await api("POST", "/esci"); } catch {} token = null; localStorage.removeItem(K); location.reload(); });
$("aggiorna").addEventListener("click", () => carica());
$("periodo").addEventListener("change", () => dati && disegna());

async function carica() {
  if (!token) return mostraEntra();
  try { dati = await api("GET", "/statistiche"); }
  catch (e) {
    if (e.stato === 401) { token = null; localStorage.removeItem(K); return mostraEntra("Accesso scaduto: entra di nuovo."); }
    if (e.stato === 403) { token = null; localStorage.removeItem(K); return mostraEntra("Questo indirizzo non può vedere le statistiche."); }
    return mostraEntra(e.message);
  }
  $("entra").classList.add("nascosto"); $("dati").classList.remove("nascosto");
  disegna();
}

const NOMI = { mora: "Mora", georgica: "Georgica", augia: "Augia" };
const box = (etichetta, valore, sotto = "") => `<div><span class="etichetta">${esc(etichetta)}</span><b>${valore}</b>${sotto ? `<small>${esc(sotto)}</small>` : ""}</div>`;

function disegna() {
  const giorni = Number($("periodo").value);
  const oggi = new Date(dati.aggiornato);
  const elenco = [...Array(giorni)].map((_, i) => new Date(oggi - (giorni - 1 - i) * 864e5).toISOString().slice(0, 10));
  const da = elenco[0];
  const ev = dati.eventi.filter((r) => r.giorno >= da);
  const somma = (f) => ev.filter(f).reduce((s, r) => s + r.n, 0);
  const visita = (r) => r.evento === "visita" || r.evento === "visita-app";

  $("riepilogo").innerHTML = box("Visite", n(somma(visita)), `di cui ${n(somma((r) => r.evento === "visita-app"))} dall'app installata`)
    + box("Nuovi utenti", n(somma((r) => r.evento === "primo-uso")), "telefoni che hanno salvato i primi dati")
    + box("App installate", n(somma((r) => r.evento === "installata")))
    + box("Clic sul codice", n(somma((r) => r.evento === "codice")), "verso GitHub");

  const perGiorno = Object.fromEntries(elenco.map((g) => [g, 0]));
  for (const r of ev) if (visita(r) && r.giorno in perGiorno) perGiorno[r.giorno] += r.n;
  const max = Math.max(1, ...Object.values(perGiorno));
  $("barre").replaceChildren(...elenco.map((g) => {
    const s = document.createElement("span"); const v = perGiorno[g];
    if (v) s.style.height = Math.max(3, (v / max) * 100) + "%"; else s.className = "zero";
    s.title = `${new Date(g).toLocaleDateString("it-IT")}: ${v} visite`; return s;
  }));

  const righe = ["mora", "georgica", "augia"].map((a) => {
    const conta = (e, p) => n(somma((r) => r.evento === e && r.pagina === p));
    return `<tr><td>${NOMI[a]}</td><td class="num">${n(somma((r) => visita(r) && r.pagina === "pagina-" + a))}</td><td class="num">${n(somma((r) => visita(r) && r.pagina === a))}</td><td class="num">${conta("primo-uso", a)}</td><td class="num">${conta("installata", a)}</td><td class="num">${n(dati.account.per_app[a])}</td></tr>`;
  }).join("");
  $("per-app").innerHTML = `<thead><tr><th></th><th class="num">Visite alla presentazione</th><th class="num">Visite all'app</th><th class="num">Nuovi utenti</th><th class="num">Installata</th><th class="num">Account con copia</th></tr></thead><tbody>${righe}
    <tr><td>Home</td><td class="num">${n(somma((r) => visita(r) && r.pagina === "home"))}</td><td></td><td></td><td class="num">${n(somma((r) => r.evento === "installata" && r.pagina === "home"))}</td><td></td></tr></tbody>`;

  const fonti = {};
  for (const r of ev) if (visita(r)) fonti[r.fonte] = (fonti[r.fonte] || 0) + r.n;
  const nuoviDa = {};
  for (const r of ev) if (r.evento === "primo-uso") nuoviDa[r.fonte] = (nuoviDa[r.fonte] || 0) + r.n;
  const ordinate = Object.entries(fonti).sort((a, b) => b[1] - a[1]).slice(0, 15);
  $("fonti").innerHTML = ordinate.length ? `<thead><tr><th>Provenienza</th><th class="num">Visite</th><th class="num">Nuovi utenti</th></tr></thead><tbody>${ordinate.map(([f, v]) => `<tr><td>${f === "diretto" ? "Diretto o sconosciuto" : esc(f)}</td><td class="num">${n(v)}</td><td class="num">${n(nuoviDa[f])}</td></tr>`).join("")}</tbody>` : "<tbody><tr><td>Ancora nessun dato.</td></tr></tbody>";

  const a = dati.account;
  $("account").innerHTML = box("Account", n(a.totale)) + box("Con copia attiva", n(a.con_copia), "hanno salvato il codice di recupero")
    + box("Nuovi in 7 giorni", n(a.nuovi_7)) + box("Nuovi in 30 giorni", n(a.nuovi_30)) + box("Entrati in 30 giorni", n(a.attivi_30));

  const g = dati.github;
  $("github").innerHTML = box("Stelle", n(g.stelle)) + box("Fork", n(g.fork)) + box("Chi lo segue", n(g.osservatori))
    + (g.traffico ? box("Download (14 giorni)", n(g.download_14), `${n(g.download_unici_14)} persone diverse`) + box("Visite (14 giorni)", n(g.visite_14), `${n(g.visitatori_unici_14)} persone diverse`) : "");
  $("github-nota").textContent = g.traffico ? "GitHub conserva download e visite solo per 14 giorni." : "Per vedere quante volte il codice viene scaricato da GitHub serve collegare GitHub in sola lettura: si fa una volta sola.";
  $("aggiornato").textContent = "Aggiornato alle " + new Date(dati.aggiornato).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) + ". Le visite di robot e di chi chiede di non essere tracciato non sono contate.";
}
carica();
