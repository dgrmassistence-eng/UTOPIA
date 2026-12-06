import { test } from "node:test";
import assert from "node:assert/strict";
import { cercaPosizione, distanza, distanzaMassima, PRECISIONE_MAX_M } from "../attese/posizione.js";

/** Un GPS finto: manda le letture indicate ({ dopo: ms, acc } oppure { dopo: ms, errore: codice }). */
function gpsFinto(letture) {
  const g = { chiusi: 0, opzioni: null };
  g.watchPosition = (ok, ko, opzioni) => {
    g.opzioni = opzioni;
    const timer = letture.map((l) => setTimeout(() => l.errore
      ? ko({ code: l.errore })
      : ok({ coords: { latitude: 45.4642, longitude: 9.19, accuracy: l.acc } }), l.dopo));
    g.ferma = () => timer.forEach(clearTimeout);
    return 7;
  };
  g.clearWatch = (id) => { if (id === 7) { g.chiusi++; g.ferma(); } };
  return g;
}
const veloce = { attesaMax: 200, affina: 30 };

test("posizione precisa: si timbra subito", async () => {
  const g = gpsFinto([{ dopo: 5, acc: 12 }]);
  assert.deepEqual(await cercaPosizione(g, veloce), { posizione: { lat: 45.4642, lon: 9.19, acc: 12 } });
  assert.equal(g.chiusi, 1);
  assert.deepEqual(g.opzioni, { enableHighAccuracy: true, maximumAge: 0, timeout: 200 });
});

test("prima una posizione vaga, poi una migliore: tiene la migliore", async () => {
  const r = await cercaPosizione(gpsFinto([{ dopo: 5, acc: 150 }, { dopo: 15, acc: 45 }]), veloce);
  assert.equal(r.posizione.acc, 45);
});

test("posizione troppo vaga fino alla fine: il timbro non si salva", async () => {
  const g = gpsFinto([{ dopo: 5, acc: 900 }, { dopo: 20, acc: 650 }]);
  const r = await cercaPosizione(g, veloce);
  assert.equal(r.errore, "imprecisa");
  assert.equal(r.migliore.acc, 650);
  assert.equal(r.posizione, undefined);
  assert.equal(g.chiusi, 1);
});

test("nessuna posizione entro il tempo massimo", async () => {
  assert.equal((await cercaPosizione(gpsFinto([]), veloce)).errore, "non trovata");
});

test("permesso negato: si ferma subito", async () => {
  const g = gpsFinto([{ dopo: 5, errore: 1 }]);
  assert.equal((await cercaPosizione(g, veloce)).errore, "negata");
  assert.equal(g.chiusi, 1);
});

test("segnale perso per un momento: continua a cercare", async () => {
  const r = await cercaPosizione(gpsFinto([{ dopo: 5, errore: 2 }, { dopo: 15, acc: 20 }]), veloce);
  assert.equal(r.posizione.acc, 20);
});

test("letture senza precisione vengono scartate", async () => {
  const r = await cercaPosizione(gpsFinto([{ dopo: 5, acc: null }, { dopo: 10, acc: 25 }]), veloce);
  assert.equal(r.posizione.acc, 25);
});

test("browser senza posizione", async () => {
  assert.deepEqual(await cercaPosizione(undefined), { errore: "assente" });
});

test("il limite di precisione è 200 metri", () => {
  assert.equal(PRECISIONE_MAX_M, 200);
});

test("distanza: un millesimo di grado di latitudine è circa 111 metri", () => {
  const d = distanza({ lat: 45, lon: 9 }, { lat: 45.001, lon: 9 });
  assert.ok(Math.abs(d - 111.2) < 0.5, String(d));
});

test("distanza massima tra i timbri, senza contare quelli senza posizione", () => {
  const a = { lat: 45, lon: 9 }, b = { lat: 45.001, lon: 9 }, c = { lat: 45.002, lon: 9 };
  assert.equal(distanzaMassima([a, b, undefined, { t: 1 }, c]), 222);
  assert.equal(distanzaMassima([a]), null);
  assert.equal(distanzaMassima([]), null);
});

import { aiutoPosizione } from "../attese/posizione.js";

test("aiuto: posizione bloccata su Chrome con il pulsante del browser", () => {
  const a = aiutoPosizione({ errore: "negata" }, { nativo: true, nonSalvato: "Timbro non salvato" });
  assert.equal(a.titolo, "Timbro non salvato: la posizione è bloccata.");
  assert.equal(a.nativo, true);
  assert.equal(a.bottone, false);
  assert.deepEqual(a.passi, []);
});

test("aiuto: posizione bloccata su iPhone, tre passi e Riprova", () => {
  const a = aiutoPosizione({ errore: "negata" }, { iphone: true });
  assert.equal(a.titolo, "La posizione è bloccata.");
  assert.equal(a.passi.length, 3);
  assert.ok(a.passi.some((p) => p.includes("Posizione esatta")));
  assert.equal(a.bottone, true);
  assert.equal(a.nativo, false);
});

test("aiuto: posizione bloccata su un browser senza il pulsante nuovo", () => {
  const a = aiutoPosizione({ errore: "negata" }, {});
  assert.ok(a.passi.some((p) => p.includes("Autorizzazioni")));
  assert.ok(aiutoPosizione({ errore: "negata" }, { app: true }).passi.some((p) => p.includes("Impostazioni sito")));
});

test("aiuto: posizione vaga, spenta o assente", () => {
  const v = aiutoPosizione({ errore: "imprecisa", migliore: { acc: 900 } }, { nonSalvato: "Timbro non salvato" });
  assert.equal(v.titolo, "Timbro non salvato: la posizione è troppo vaga (±900 m).");
  assert.ok(v.testo.includes("200 m"));
  assert.equal(v.bottone, true);
  assert.equal(aiutoPosizione({ errore: "non trovata" }).bottone, true);
  assert.equal(aiutoPosizione({ errore: "assente" }).bottone, false);
});

import { urlMappa } from "../attese/posizione.js";
import { leggiPunti } from "../mappa/punti.js";

test("mappa: i timbri si aprono sulla mappa di UTOPIA, senza servizi esterni", () => {
  const punti = [{ lat: 45.4642, lon: 9.19, acc: 15, nome: "Arrivato" }, { lat: 45.4652, lon: 9.19, acc: 8, nome: "Inizio operazioni, porta 3" }, { t: 1 }];
  const u = urlMappa(punti);
  assert.ok(u.startsWith("/mappa/?p="), u);
  assert.deepEqual(leggiPunti(new URL(u, "https://utopia.dgrm.studio").search), punti.slice(0, 2));
  assert.ok(urlMappa(punti.slice(0, 1), "https://utopia.dgrm.studio").startsWith("https://utopia.dgrm.studio/mappa/?p=45.4642%2C9.19%2C15%2CArrivato"));
  assert.equal(urlMappa([{ t: 1 }]), null);
  assert.equal(urlMappa(undefined), null);
});
