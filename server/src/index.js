/* UTOPIA · conto — Worker Cloudflare per gli account facoltativi.
   Accesso con un codice di 6 cifre via email, niente password.
   Gli archivi arrivano già cifrati dal telefono (AES-GCM): qui si conservano soltanto. */

const APP = new Set(["georgica", "mora", "augia"]);
const MINUTO = 60_000, ORA = 60 * MINUTO, GIORNO = 24 * ORA;
const DURATA_CODICE = 15 * MINUTO;
const DURATA_SESSIONE = 90 * GIORNO;
const CODICI_PER_ORA = 5;          // per indirizzo
const TENTATIVI = 5;               // per codice
const MAX_DATI = 1_900_000;        // una riga D1 sta sotto i 2 MB
const EVENTI = new Set(["visita", "visita-app", "primo-uso", "installata", "codice"]);
const PAGINE = new Set(["home", "mora", "georgica", "augia", "pagina-mora", "pagina-georgica", "pagina-augia", "idee", "privacy", "accesso", "altro"]);
const REPO = "dgrmassistence-eng/UTOPIA";
const EMAIL_OK = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

const json = (dati, stato = 200) => new Response(JSON.stringify(dati), {
  status: stato,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" }
});
const errore = (stato, messaggio) => json({ errore: messaggio }, stato);

const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const impronta = async (testo) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(testo)));
const casuale = (n) => crypto.getRandomValues(new Uint8Array(n));
const tokenCasuale = () => btoa(String.fromCharCode(...casuale(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const codiceCasuale = () => {
  // 6 cifre uniformi: scarta i valori che darebbero più peso alle prime cifre
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= 4_294_000_000);
  return String(a[0] % 1_000_000).padStart(6, "0");
};
const normalizza = (email) => String(email || "").trim().toLowerCase();

async function corpo(req) {
  try { return await req.json(); } catch { return null; }
}

/** Invio vero, con Resend. Nei test si passa un'altra funzione. */
async function inviaConResend(env, a, codice) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env.MITTENTE,
      to: [a],
      subject: `${codice} è il tuo codice UTOPIA`,
      text: `Il tuo codice per entrare in UTOPIA è ${codice}.\n\nVale 15 minuti. Se non l'hai chiesto tu, ignora questa email: senza il codice nessuno può entrare.\n\nUTOPIA · utopia.dgrm.studio`
    })
  });
  if (!r.ok) throw new Error("invio non riuscito " + r.status);
}

async function utenteDaToken(req, env, adesso) {
  const m = /^Bearer\s+(\S{20,200})$/.exec(req.headers.get("authorization") || "");
  if (!m) return null;
  const imp = await impronta(m[1]);
  const s = await env.DB.prepare("SELECT s.utente, s.scade, u.email FROM sessioni s JOIN utenti u ON u.id = s.utente WHERE s.impronta = ?").bind(imp).first();
  if (!s || s.scade < adesso) return null;
  if (s.scade - adesso < DURATA_SESSIONE / 3) {
    await env.DB.prepare("UPDATE sessioni SET scade = ? WHERE impronta = ?").bind(adesso + DURATA_SESSIONE, imp).run();
  }
  return { id: s.utente, email: s.email, impronta: imp };
}

export async function gestisci(req, env, { invia = inviaConResend, adesso = Date.now(), prendi = fetch } = {}) {
  const url = new URL(req.url);
  const via = url.pathname.replace(/^\/(api\/conto|sincro)/, "").replace(/\/+$/, "") || "/";
  const metodo = req.method;

  if (via === "/stato" && metodo === "GET") {
    return json({ pronto: Boolean(env.RESEND_API_KEY && env.PEPE) });
  }

  if (via === "/accesso" && metodo === "POST") {
    const b = await corpo(req);
    const email = normalizza(b?.email);
    if (email.length > 254 || !EMAIL_OK.test(email)) return errore(400, "Indirizzo email non valido.");
    const recenti = await env.DB.prepare("SELECT COUNT(*) AS n FROM codici WHERE email = ? AND creato > ?").bind(email, adesso - ORA).first();
    if (recenti.n >= CODICI_PER_ORA) return errore(429, "Troppe richieste per questo indirizzo. Riprova tra un'ora.");
    const oggi = await env.DB.prepare("SELECT COUNT(*) AS n FROM codici WHERE creato > ?").bind(adesso - GIORNO).first();
    if (oggi.n >= Number(env.EMAIL_AL_GIORNO || 90)) return errore(503, "Oggi abbiamo inviato troppi codici. Riprova domani.");
    const codice = codiceCasuale();
    await env.DB.prepare("INSERT INTO codici (email, impronta, creato, scade) VALUES (?, ?, ?, ?)")
      .bind(email, await impronta(`${env.PEPE}|${email}|${codice}`), adesso, adesso + DURATA_CODICE).run();
    try { await invia(env, email, codice); }
    catch { return errore(502, "Non siamo riusciti a inviare l'email. Riprova tra poco."); }
    return json({ ok: true });
  }

  if (via === "/verifica" && metodo === "POST") {
    const b = await corpo(req);
    const email = normalizza(b?.email);
    const codice = String(b?.codice || "").replace(/\D/g, "");
    if (!EMAIL_OK.test(email) || codice.length !== 6) return errore(400, "Codice non valido.");
    const c = await env.DB.prepare("SELECT id, impronta, tentativi FROM codici WHERE email = ? AND scade > ? ORDER BY creato DESC LIMIT 1").bind(email, adesso).first();
    if (!c) return errore(400, "Il codice è scaduto: chiedine uno nuovo.");
    if (c.tentativi >= TENTATIVI) return errore(429, "Troppi tentativi: chiedi un codice nuovo.");
    if (c.impronta !== await impronta(`${env.PEPE}|${email}|${codice}`)) {
      await env.DB.prepare("UPDATE codici SET tentativi = tentativi + 1 WHERE id = ?").bind(c.id).run();
      return errore(400, "Codice sbagliato.");
    }
    // I codici usati restano (scaduti) fino alla pulizia notturna, così il limite giornaliero li conta.
    await env.DB.prepare("UPDATE codici SET scade = ? WHERE email = ?").bind(adesso, email).run();
    let u = await env.DB.prepare("SELECT id FROM utenti WHERE email = ?").bind(email).first();
    if (!u) {
      u = { id: crypto.randomUUID() };
      await env.DB.prepare("INSERT INTO utenti (id, email, creato, ultimo_accesso) VALUES (?, ?, ?, ?)").bind(u.id, email, adesso, adesso).run();
    } else {
      await env.DB.prepare("UPDATE utenti SET ultimo_accesso = ? WHERE id = ?").bind(adesso, u.id).run();
    }
    const token = tokenCasuale();
    await env.DB.prepare("INSERT INTO sessioni (impronta, utente, creato, scade) VALUES (?, ?, ?, ?)").bind(await impronta(token), u.id, adesso, adesso + DURATA_SESSIONE).run();
    const p = await env.DB.prepare("SELECT sale, verifica FROM profili WHERE utente = ?").bind(u.id).first();
    return json({ token, profilo: p || null });
  }

  // Statistiche anonime: un totale per giorno, evento, pagina e provenienza. Nient'altro viene salvato.
  if (via === "/conta" && metodo === "POST") {
    const b = await corpo(req);
    const evento = String(b?.e || ""), pagina = String(b?.p || "");
    if (!EVENTI.has(evento) || !PAGINE.has(pagina)) return new Response(null, { status: 204 });
    const f = String(b?.f || "").toLowerCase().replace(/^www\./, "");
    const fonte = /^[a-z0-9][a-z0-9._-]{0,39}$/.test(f) ? f : "diretto";
    const giorno = new Date(adesso).toISOString().slice(0, 10);
    await env.DB.prepare("INSERT INTO conteggi (giorno, evento, pagina, fonte, n) VALUES (?, ?, ?, ?, 1) ON CONFLICT(giorno, evento, pagina, fonte) DO UPDATE SET n = n + 1")
      .bind(giorno, evento, pagina, fonte).run();
    return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  }

  // Da qui in poi serve un accesso valido.
  const u = await utenteDaToken(req, env, adesso);
  if (!u) return errore(401, "Accesso scaduto: entra di nuovo.");

  if (via === "/io" && metodo === "GET") {
    const p = await env.DB.prepare("SELECT sale, verifica FROM profili WHERE utente = ?").bind(u.id).first();
    const { results } = await env.DB.prepare("SELECT app, versione, aggiornato, length(dati) AS dimensione FROM archivi WHERE utente = ?").bind(u.id).all();
    return json({ email: u.email, profilo: p || null, archivi: results });
  }

  if (via === "/io/chiave" && metodo === "PUT") {
    const b = await corpo(req);
    const sale = String(b?.sale || ""), verifica = String(b?.verifica || "");
    if (!/^[A-Za-z0-9+/=_-]{16,100}$/.test(sale) || !/^[A-Za-z0-9+/=_-]{16,200}$/.test(verifica)) return errore(400, "Dati della chiave non validi.");
    const r = await env.DB.prepare("INSERT INTO profili (utente, sale, verifica) VALUES (?, ?, ?) ON CONFLICT(utente) DO NOTHING").bind(u.id, sale, verifica).run();
    if (!r.meta.changes) return errore(409, "La chiave di questo account esiste già.");
    return json({ ok: true });
  }

  if (via === "/esci" && metodo === "POST") {
    await env.DB.prepare("DELETE FROM sessioni WHERE impronta = ?").bind(u.impronta).run();
    return json({ ok: true });
  }

  if (via === "/io" && metodo === "DELETE") {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM archivi WHERE utente = ?").bind(u.id),
      env.DB.prepare("DELETE FROM profili WHERE utente = ?").bind(u.id),
      env.DB.prepare("DELETE FROM sessioni WHERE utente = ?").bind(u.id),
      env.DB.prepare("DELETE FROM codici WHERE email = ?").bind(u.email),
      env.DB.prepare("DELETE FROM utenti WHERE id = ?").bind(u.id)
    ]);
    return json({ ok: true });
  }

  if (via === "/statistiche" && metodo === "GET") {
    if (!env.STATISTICHE_EMAIL || u.email !== normalizza(env.STATISTICHE_EMAIL)) return errore(403, "Questa pagina è riservata.");
    return json(await statistiche(env, adesso, u.id, { prendi }));
  }

  const m = /^\/archivio\/([a-z]+)$/.exec(via);
  if (m) {
    const app = m[1];
    if (!APP.has(app)) return errore(404, "App sconosciuta.");
    if (metodo === "GET") {
      const a = await env.DB.prepare("SELECT versione, dati, aggiornato FROM archivi WHERE utente = ? AND app = ?").bind(u.id, app).first();
      return json(a || { versione: 0, dati: null, aggiornato: null });
    }
    if (metodo === "PUT") {
      const b = await corpo(req);
      const dati = b?.dati, attesa = Number(b?.versione_attesa);
      if (typeof dati !== "string" || !dati || !Number.isInteger(attesa) || attesa < 0) return errore(400, "Archivio non valido.");
      if (dati.length > MAX_DATI) return errore(413, "Archivio troppo grande.");
      const r = attesa === 0
        ? await env.DB.prepare("INSERT INTO archivi (utente, app, versione, dati, aggiornato) VALUES (?, ?, 1, ?, ?) ON CONFLICT(utente, app) DO NOTHING").bind(u.id, app, dati, adesso).run()
        : await env.DB.prepare("UPDATE archivi SET versione = versione + 1, dati = ?, aggiornato = ? WHERE utente = ? AND app = ? AND versione = ?").bind(dati, adesso, u.id, app, attesa).run();
      if (!r.meta.changes) {
        const ora = await env.DB.prepare("SELECT versione FROM archivi WHERE utente = ? AND app = ?").bind(u.id, app).first();
        return json({ errore: "Nel frattempo un altro dispositivo ha salvato.", versione: ora?.versione ?? 0 }, 409);
      }
      return json({ versione: attesa + 1, aggiornato: adesso });
    }
  }

  return errore(404, "Indirizzo sconosciuto.");
}

/** Numeri per la pagina riservata: solo totali, nessun dato delle persone. */
export async function statistiche(env, adesso, admin, { prendi = fetch } = {}) {
  const da = new Date(adesso - 90 * GIORNO).toISOString().slice(0, 10);
  const conta = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()).n;
  const { results: eventi } = await env.DB.prepare("SELECT giorno, evento, pagina, fonte, n FROM conteggi WHERE giorno >= ? ORDER BY giorno").bind(da).all();
  const { results: perApp } = await env.DB.prepare("SELECT app, COUNT(*) AS n FROM archivi WHERE utente != ? GROUP BY app").bind(admin).all();
  const account = {
    totale: await conta("SELECT COUNT(*) AS n FROM utenti WHERE id != ?", admin),
    con_copia: await conta("SELECT COUNT(*) AS n FROM profili WHERE utente != ?", admin),
    nuovi_7: await conta("SELECT COUNT(*) AS n FROM utenti WHERE id != ? AND creato > ?", admin, adesso - 7 * GIORNO),
    nuovi_30: await conta("SELECT COUNT(*) AS n FROM utenti WHERE id != ? AND creato > ?", admin, adesso - 30 * GIORNO),
    attivi_30: await conta("SELECT COUNT(*) AS n FROM utenti WHERE id != ? AND ultimo_accesso > ?", admin, adesso - 30 * GIORNO),
    per_app: Object.fromEntries(perApp.map((r) => [r.app, r.n]))
  };
  const github = {};
  const gh = async (via) => {
    const h = { "user-agent": "utopia-statistiche", accept: "application/vnd.github+json", ...(env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {}) };
    const r = await prendi(`https://api.github.com/repos/${REPO}${via}`, { headers: h });
    return r.ok ? r.json() : null;
  };
  try {
    const r = await gh("");
    if (r) Object.assign(github, { stelle: r.stargazers_count, fork: r.forks_count, osservatori: r.subscribers_count });
    if (env.GITHUB_TOKEN) {
      const [c, v] = await Promise.all([gh("/traffic/clones"), gh("/traffic/views")]);
      if (c) Object.assign(github, { download_14: c.count, download_unici_14: c.uniques });
      if (v) Object.assign(github, { visite_14: v.count, visitatori_unici_14: v.uniques });
    }
  } catch { /* GitHub non raggiungibile: si mostra il resto */ }
  github.traffico = Boolean(env.GITHUB_TOKEN);
  return { aggiornato: adesso, eventi, account, github };
}

/** Pulizia notturna: codici e sessioni scaduti. */
export async function pulisci(env, adesso = Date.now()) {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM codici WHERE scade < ? AND creato < ?").bind(adesso, adesso - GIORNO),
    env.DB.prepare("DELETE FROM sessioni WHERE scade < ?").bind(adesso)
  ]);
}

export default {
  async fetch(req, env) {
    try { return await gestisci(req, env); }
    catch { return errore(500, "Errore del server. Riprova tra poco."); }
  },
  async scheduled(_evento, env, ctx) { ctx.waitUntil(pulisci(env)); }
};
