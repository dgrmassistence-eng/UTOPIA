import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { gestisci, pulisci } from "../server/src/index.js";
import {
  generaCodice, pulisciCodice, codiceValido, nuovoSale, derivaChiave, verificaDi, cifra, decifra,
  entra, richiediCodice, creaChiave, apriChiave, creaSincro, leggiConto, eliminaConto
} from "../assets/conto.js";
import { unisciRemoto, aggiungiEvento, verificaCatena, contenuto } from "../quaderno/registro.js";

/* D1 finto sopra SQLite di Node: stessa interfaccia (prepare/bind/first/run/all/batch). */
function d1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; }
  });
  return { exec: (s) => db.exec(s), prepare: (sql) => stmt(sql), batch: async (l) => Promise.all(l.map((s) => s.run())) };
}
async function ambiente() {
  const DB = d1();
  DB.exec(await readFile(new URL("../server/schema.sql", import.meta.url), "utf8"));
  const posta = [];
  const env = { DB, PEPE: "pepe-di-prova", MITTENTE: "UTOPIA <prova@example.org>", EMAIL_AL_GIORNO: "90" };
  const invia = async (_env, a, codice) => { posta.push({ a, codice }); };
  let adesso = Date.UTC(2027, 0, 10);
  const chiama = async (metodo, via, corpo, token) => {
    const r = await gestisci(new Request("https://x.test/api/conto" + via, {
      method: metodo, headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo)
    }), env, { invia, adesso });
    return { stato: r.status, dati: await r.json() };
  };
  return { env, posta, chiama, avanza: (ms) => { adesso += ms; }, get adesso() { return adesso; } };
}
async function accedi(a, email = "anna@example.org") {
  await a.chiama("POST", "/accesso", { email });
  const { dati } = await a.chiama("POST", "/verifica", { email, codice: a.posta.at(-1).codice });
  return dati;
}

/* ---------- server ---------- */

test("server: il codice arriva per email e dà un accesso", async () => {
  const a = await ambiente();
  assert.equal((await a.chiama("POST", "/accesso", { email: "Anna@Example.org " })).stato, 200);
  assert.equal(a.posta.length, 1);
  assert.match(a.posta[0].codice, /^\d{6}$/);
  assert.equal(a.posta[0].a, "anna@example.org");
  const r = await a.chiama("POST", "/verifica", { email: "anna@example.org", codice: a.posta[0].codice });
  assert.equal(r.stato, 200);
  assert.ok(r.dati.token.length > 30);
  assert.equal(r.dati.profilo, null);
  const io = await a.chiama("GET", "/io", undefined, r.dati.token);
  assert.equal(io.dati.email, "anna@example.org");
  // il codice usato non vale una seconda volta
  assert.equal((await a.chiama("POST", "/verifica", { email: "anna@example.org", codice: a.posta[0].codice })).stato, 400);
});

test("server: /stato dice se le email sono pronte", async () => {
  const a = await ambiente();
  assert.deepEqual((await a.chiama("GET", "/stato")).dati, { pronto: false });
  a.env.RESEND_API_KEY = "re_prova";
  assert.deepEqual((await a.chiama("GET", "/stato")).dati, { pronto: true });
});

test("server: email sbagliata, codice sbagliato, troppi tentativi, codice scaduto", async () => {
  const a = await ambiente();
  assert.equal((await a.chiama("POST", "/accesso", { email: "non-è-una-email" })).stato, 400);
  await a.chiama("POST", "/accesso", { email: "b@example.org" });
  const giusto = a.posta[0].codice, sbagliato = giusto === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++) assert.equal((await a.chiama("POST", "/verifica", { email: "b@example.org", codice: sbagliato })).stato, 400);
  assert.equal((await a.chiama("POST", "/verifica", { email: "b@example.org", codice: giusto })).stato, 429);
  await a.chiama("POST", "/accesso", { email: "b@example.org" });
  a.avanza(16 * 60_000);
  assert.equal((await a.chiama("POST", "/verifica", { email: "b@example.org", codice: a.posta.at(-1).codice })).stato, 400);
});

test("server: al massimo 5 codici l'ora per indirizzo e un tetto al giorno", async () => {
  const a = await ambiente();
  for (let i = 0; i < 5; i++) assert.equal((await a.chiama("POST", "/accesso", { email: "c@example.org" })).stato, 200);
  assert.equal((await a.chiama("POST", "/accesso", { email: "c@example.org" })).stato, 429);
  a.avanza(61 * 60_000);
  assert.equal((await a.chiama("POST", "/accesso", { email: "c@example.org" })).stato, 200);
  a.env.EMAIL_AL_GIORNO = "7";
  assert.equal((await a.chiama("POST", "/accesso", { email: "d@example.org" })).stato, 200);
  assert.equal((await a.chiama("POST", "/accesso", { email: "e@example.org" })).stato, 503);
});

test("server: senza accesso valido non si legge niente", async () => {
  const a = await ambiente();
  assert.equal((await a.chiama("GET", "/archivio/georgica")).stato, 401);
  assert.equal((await a.chiama("GET", "/archivio/georgica", undefined, "x".repeat(43))).stato, 401);
  const { token } = await accedi(a);
  a.avanza(91 * 24 * 3_600_000);
  assert.equal((await a.chiama("GET", "/io", undefined, token)).stato, 401);
});

test("server: archivio con versioni, conflitto 409, app sconosciuta, limite di dimensione", async () => {
  const a = await ambiente();
  const { token } = await accedi(a);
  assert.deepEqual((await a.chiama("GET", "/archivio/georgica", undefined, token)).dati, { versione: 0, dati: null, aggiornato: null });
  assert.equal((await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.AAAA", versione_attesa: 0 }, token)).dati.versione, 1);
  assert.equal((await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.BBBB", versione_attesa: 0 }, token)).stato, 409);
  assert.equal((await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.BBBB", versione_attesa: 1 }, token)).dati.versione, 2);
  const vecchio = await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.CCCC", versione_attesa: 1 }, token);
  assert.equal(vecchio.stato, 409);
  assert.equal(vecchio.dati.versione, 2);
  assert.equal((await a.chiama("GET", "/archivio/georgica", undefined, token)).dati.dati, "u1.n.BBBB");
  assert.equal((await a.chiama("GET", "/archivio/facebook", undefined, token)).stato, 404);
  assert.equal((await a.chiama("PUT", "/archivio/mora", { dati: "x".repeat(1_900_001), versione_attesa: 0 }, token)).stato, 413);
});

test("server: ognuno vede solo i propri archivi", async () => {
  const a = await ambiente();
  const anna = await accedi(a, "anna@example.org");
  const bruno = await accedi(a, "bruno@example.org");
  await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.ANNA", versione_attesa: 0 }, anna.token);
  assert.equal((await a.chiama("GET", "/archivio/georgica", undefined, bruno.token)).dati.versione, 0);
});

test("server: la chiave si registra una volta sola; elimina cancella tutto; esci chiude l'accesso", async () => {
  const a = await ambiente();
  const { token } = await accedi(a);
  const k = { sale: "c2FsZS1kaS1wcm92YS0xMjM=", verifica: "a".repeat(64) };
  assert.equal((await a.chiama("PUT", "/io/chiave", k, token)).stato, 200);
  assert.equal((await a.chiama("PUT", "/io/chiave", k, token)).stato, 409);
  const di_nuovo = await accedi(a);
  assert.deepEqual(di_nuovo.profilo, k);
  await a.chiama("PUT", "/archivio/georgica", { dati: "u1.n.AAAA", versione_attesa: 0 }, token);
  assert.equal((await a.chiama("POST", "/esci", undefined, di_nuovo.token)).stato, 200);
  assert.equal((await a.chiama("GET", "/io", undefined, di_nuovo.token)).stato, 401);
  assert.equal((await a.chiama("DELETE", "/io", undefined, token)).stato, 200);
  assert.equal((await a.chiama("GET", "/io", undefined, token)).stato, 401);
  const nuovo = await accedi(a);
  assert.equal(nuovo.profilo, null);
  assert.equal((await a.chiama("GET", "/archivio/georgica", undefined, nuovo.token)).dati.versione, 0);
});

test("server: la pulizia toglie codici e sessioni scaduti", async () => {
  const a = await ambiente();
  await accedi(a);
  await a.chiama("POST", "/accesso", { email: "z@example.org" });
  await pulisci(a.env, a.adesso + 100 * 24 * 3_600_000);
  assert.equal((await a.env.DB.prepare("SELECT COUNT(*) AS n FROM codici").first()).n, 0);
  assert.equal((await a.env.DB.prepare("SELECT COUNT(*) AS n FROM sessioni").first()).n, 0);
});

/* ---------- crittografia ---------- */

test("codice di recupero: 20 caratteri leggibili, tollera minuscole e lettere simili", () => {
  const c = generaCodice();
  assert.match(c, /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){4}$/);
  assert.ok(codiceValido(c.toLowerCase().replace(/-/g, " ")));
  assert.equal(pulisciCodice("abcd-efgh-o1l0"), "ABCDEFGH0110");
  assert.notEqual(generaCodice(), generaCodice());
  assert.equal(codiceValido("1234"), false);
});

test("cifratura: andata e ritorno, chiave sbagliata o app diversa non aprono", async () => {
  const sale = nuovoSale();
  const k = await derivaChiave("AAAA-BBBB-CCCC-DDDD-EEEE", sale, 1000);
  const k2 = await derivaChiave("aaaa bbbb cccc dddd eeee", sale, 1000);
  assert.deepEqual(k, k2);
  assert.equal(await verificaDi(k), await verificaDi(k2));
  const dati = { trattamenti: [{ id: "t1", nome: "Rame è ok" }], n: 42 };
  const testo = await cifra(k, dati, "georgica");
  assert.match(testo, /^u1\.[zn]\./);
  assert.ok(!testo.includes("Rame"));
  assert.deepEqual(await decifra(k, testo, "georgica"), dati);
  const altra = await derivaChiave("ZZZZ-BBBB-CCCC-DDDD-EEEE", sale, 1000);
  await assert.rejects(decifra(altra, testo, "georgica"));
  await assert.rejects(decifra(k, testo, "mora"));
  assert.notEqual(await cifra(k, dati, "georgica"), testo); // IV nuovo ogni volta
});

/* ---------- unione dei quaderni ---------- */

const tratt = (id, extra = {}) => ({ id, stato: "registrato", creato: 1000, registrato: 1000, luogo: "Vigna", coltura: "Vite", prodotto: { nome: "P", registrazione: "1" }, dose: "2", unita: "l/ha", data: "2027-03-01", ...extra });
async function quaderno(trattamenti) {
  const db = { azienda: {}, appezzamenti: [], trattamenti: [], catena: [], recenti: [], carenze: {} };
  for (const t of trattamenti) { db.trattamenti.push(t); await aggiungiEvento(db.catena, { tipo: "registrazione", id: t.id, t: t.registrato, dati: contenuto(t) }); }
  return db;
}

test("unione: un telefono vuoto prende tutto, catena compresa", async () => {
  const remoto = await quaderno([tratt("a"), tratt("b")]);
  remoto.azienda = { ragione: "Az. Rossi" };
  const db = { azienda: {}, appezzamenti: [], trattamenti: [], catena: [], recenti: [], carenze: {} };
  const r = await unisciRemoto(db, structuredClone(remoto));
  assert.equal(r.nuovi, 2);
  assert.deepEqual(db.catena, remoto.catena);
  assert.equal(db.azienda.ragione, "Az. Rossi");
  assert.ok(await verificaCatena(db.catena, db.trattamenti));
});

test("unione: aggiunge i trattamenti nuovi, accetta le correzioni più recenti, la catena resta integra", async () => {
  const db = await quaderno([tratt("a"), tratt("b")]);
  db.azienda = { ragione: "Locale", cuaa: "" };
  const remoto = await quaderno([tratt("a", { dose: "3", storia: [{ t: 5000, motivo: "dose" }] }), tratt("b"), tratt("c", { creato: 2000, registrato: 2000 })]);
  remoto.azienda = { ragione: "Remota", cuaa: "RSSMRA" };
  remoto.appezzamenti = [{ id: "p1", nome: "Vigna" }];
  const r = await unisciRemoto(db, structuredClone(remoto), 9000);
  assert.deepEqual(r, { nuovi: 1, aggiornati: 1, appezzamenti: 1 });
  assert.equal(db.trattamenti.find((t) => t.id === "a").dose, "3");
  assert.equal(db.trattamenti.length, 3);
  assert.deepEqual(db.azienda, { ragione: "Locale", cuaa: "RSSMRA" });
  assert.ok(await verificaCatena(db.catena, db.trattamenti));
  assert.deepEqual(db.catena.slice(-2).map((e) => e.tipo), ["importazione", "importazione"]);
  // una seconda unione uguale non cambia niente
  const n = db.catena.length;
  assert.deepEqual(await unisciRemoto(db, structuredClone(remoto)), { nuovi: 0, aggiornati: 0, appezzamenti: 0 });
  assert.equal(db.catena.length, n);
});

test("unione: la versione locale più recente vince; un'eliminazione remota arriva", async () => {
  const db = await quaderno([tratt("a", { dose: "9", storia: [{ t: 8000, motivo: "x" }] }), tratt("b")]);
  const remoto = await quaderno([tratt("a", { dose: "3", storia: [{ t: 5000, motivo: "y" }] }), tratt("b", { stato: "eliminato", eliminato: { t: 6000, motivo: "doppio" } })]);
  const r = await unisciRemoto(db, structuredClone(remoto), 9000);
  assert.equal(db.trattamenti.find((t) => t.id === "a").dose, "9");
  assert.equal(db.trattamenti.find((t) => t.id === "b").stato, "eliminato");
  assert.equal(r.aggiornati, 1);
  assert.equal(db.catena.at(-1).tipo, "eliminazione");
  assert.ok(await verificaCatena(db.catena, db.trattamenti));
});

/* ---------- dal telefono al server e su un altro telefono ---------- */

test("due telefoni: attiva su uno, apri col codice di recupero sull'altro, i dati si uniscono", async () => {
  const a = await ambiente();
  const memoria = new Map();
  globalThis.localStorage = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
  globalThis.fetch = async (url, o = {}) => gestisci(new Request("https://x.test" + url, o), a.env, { invia: async (_e, to, codice) => a.posta.push({ a: to, codice }), adesso: a.adesso });
  const telefono = () => { const m = new Map(memoria); return m; };
  const usa = (m) => { memoria.clear(); for (const [k, v] of m) memoria.set(k, v); };

  // Telefono 1: accesso, nuova chiave, prima copia
  const q1 = await quaderno([tratt("a")]);
  await richiediCodice("anna@example.org");
  await entra("anna@example.org", a.posta.at(-1).codice);
  const codice = generaCodice();
  await creaChiave(codice);
  const s1 = creaSincro({ app: "georgica", esporta: () => q1, unisci: async (r) => { await unisciRemoto(q1, r); } });
  await s1.sincronizza();
  assert.equal(s1.stato.fase, "ok");
  assert.equal(leggiConto().versioni.georgica, 1);
  const salvato = (await a.env.DB.prepare("SELECT dati FROM archivi").first()).dati;
  assert.ok(!salvato.includes("Vigna"), "sul server solo testo cifrato");
  const primo = telefono();

  // Telefono 2: vuoto, entra con la stessa email e apre con il codice di recupero
  usa(new Map());
  const q2 = { azienda: {}, appezzamenti: [], trattamenti: [], catena: [], recenti: [], carenze: {} };
  await richiediCodice("anna@example.org");
  const r = await entra("anna@example.org", a.posta.at(-1).codice);
  assert.ok(r.profilo);
  assert.equal(await apriChiave("AAAA-AAAA-AAAA-AAAA-AAAA"), false);
  assert.equal(await apriChiave(codice.toLowerCase()), true);
  const s2 = creaSincro({ app: "georgica", esporta: () => q2, unisci: async (x) => { await unisciRemoto(q2, x); } });
  await s2.sincronizza();
  assert.equal(q2.trattamenti.length, 1);
  q2.trattamenti.push(tratt("b", { creato: 3000, registrato: 3000 }));
  await aggiungiEvento(q2.catena, { tipo: "registrazione", id: "b", t: 3000, dati: contenuto(q2.trattamenti[1]) });
  await s2.sincronizza();
  assert.ok(leggiConto().versioni.georgica >= 2);
  const secondo = telefono();

  // Telefono 1 aggiunge «c» senza sapere di «b»: prima prende «b», poi salva
  usa(primo);
  q1.trattamenti.push(tratt("c", { creato: 4000, registrato: 4000 }));
  await aggiungiEvento(q1.catena, { tipo: "registrazione", id: "c", t: 4000, dati: contenuto(q1.trattamenti[1]) });
  await s1.sincronizza();
  assert.deepEqual(q1.trattamenti.map((t) => t.id).sort(), ["a", "b", "c"]);
  assert.ok(await verificaCatena(q1.catena, q1.trattamenti));

  // E il secondo telefono riceve «c»
  usa(secondo);
  await s2.sincronizza();
  assert.deepEqual(q2.trattamenti.map((t) => t.id).sort(), ["a", "b", "c"]);

  // Una copia senza cambiamenti non riscrive il server
  const v = leggiConto().versioni.georgica;
  await s2.sincronizza();
  assert.equal(leggiConto().versioni.georgica, v);

  await eliminaConto();
  assert.equal(leggiConto(), null);
  assert.equal((await a.env.DB.prepare("SELECT COUNT(*) AS n FROM archivi").first()).n, 0);
});

test("server: statistiche anonime e pagina riservata", async () => {
  const a = await ambiente();
  a.env.STATISTICHE_EMAIL = "idee@example.org";
  const conta = (corpo) => gestisci(new Request("https://x.test/sincro/conta/", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }), a.env, { adesso: a.adesso });
  assert.equal((await conta({ e: "visita", p: "home", f: "instagram.com" })).status, 204);
  await conta({ e: "visita", p: "home", f: "www.Instagram.com" });
  await conta({ e: "primo-uso", p: "mora", f: "<script>" });
  await conta({ e: "inventato", p: "home" });
  await conta({ e: "visita", p: "/etc/passwd" });
  // un utente normale non vede le statistiche
  const anna = await accedi(a);
  assert.equal((await a.chiama("GET", "/statistiche", undefined, anna.token)).stato, 403);
  // l'amministratore sì, e non viene contato tra gli account
  const io = await accedi(a, "idee@example.org");
  const prendi = async (u) => ({ ok: true, json: async () => (u.endsWith("UTOPIA") ? { stargazers_count: 3, forks_count: 1, subscribers_count: 2 } : {}) });
  const r = await gestisci(new Request("https://x.test/api/conto/statistiche", { headers: { authorization: "Bearer " + io.token } }), a.env, { adesso: a.adesso, prendi });
  const d = await r.json();
  assert.equal(r.status, 200);
  assert.equal(d.account.totale, 1);
  assert.equal(d.github.stelle, 3);
  assert.equal(d.github.traffico, false);
  const visite = d.eventi.filter((x) => x.evento === "visita");
  assert.deepEqual(visite.map((x) => [x.pagina, x.fonte, x.n]), [["home", "instagram.com", 2]]);
  assert.deepEqual(d.eventi.filter((x) => x.evento === "primo-uso").map((x) => x.fonte), ["diretto"]);
  assert.equal(d.eventi.length, 2);
});
