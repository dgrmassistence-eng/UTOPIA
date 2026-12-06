/* UTOPIA · Mora — la posizione è obbligatoria: un timbro vale solo insieme al punto in cui è stato preso.
   Qui la ricerca della posizione e le distanze, senza interfaccia, così si provano con i test. */

/** Oltre questo raggio, in metri, la posizione è troppo vaga per timbrare. */
export const PRECISIONE_MAX_M = 200;
/** Con questa precisione, in metri, si timbra subito senza aspettare una lettura migliore. */
export const PRECISIONE_OTTIMA_M = 30;
/** Tempo massimo per trovare la posizione, compreso il tempo per rispondere alla richiesta del telefono. */
export const ATTESA_MAX_MS = 45000;
/** Dopo la prima posizione valida, quanto si aspetta una lettura più precisa. */
export const AFFINA_MS = 4000;

/**
 * Cerca la posizione con il GPS del telefono (`geo` è navigator.geolocation).
 * Risolve { posizione: { lat, lon, acc } } oppure { errore, migliore } con errore:
 * "assente" (il browser non dà la posizione), "negata" (permesso negato),
 * "imprecisa" (trovata solo oltre PRECISIONE_MAX_M), "non trovata".
 */
export function cercaPosizione(geo, opzioni = {}) {
  const {
    precisioneMax = PRECISIONE_MAX_M, ottima = PRECISIONE_OTTIMA_M,
    attesaMax = ATTESA_MAX_MS, affina = AFFINA_MS, aggiorna = () => {}
  } = opzioni;
  return new Promise((risolvi) => {
    if (!geo || typeof geo.watchPosition !== "function") return risolvi({ errore: "assente" });
    let migliore = null, chiuso = false, id = null, tAffina = null;
    const chiudi = (esito) => {
      if (chiuso) return;
      chiuso = true;
      clearTimeout(tMax); clearTimeout(tAffina);
      if (id !== null) geo.clearWatch(id);
      risolvi(esito);
    };
    const tMax = setTimeout(() => chiudi(migliore && migliore.acc <= precisioneMax
      ? { posizione: migliore }
      : { errore: migliore ? "imprecisa" : "non trovata", migliore }), attesaMax);
    id = geo.watchPosition((p) => {
      const c = p && p.coords;
      const numero = (n) => typeof n === "number" && Number.isFinite(n);
      if (!c || !numero(c.latitude) || !numero(c.longitude) || !numero(c.accuracy) || c.accuracy < 0) return;
      const l = { lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6), acc: Math.round(c.accuracy) };
      if (!migliore || l.acc < migliore.acc) migliore = l;
      aggiorna(migliore);
      if (migliore.acc <= ottima) chiudi({ posizione: migliore });
      else if (migliore.acc <= precisioneMax && tAffina === null) tAffina = setTimeout(() => chiudi({ posizione: migliore }), affina);
    }, (err) => { if (err && err.code === 1) chiudi({ errore: "negata" }); },
    { enableHighAccuracy: true, maximumAge: 0, timeout: attesaMax });
    if (chiuso && id !== null) geo.clearWatch(id); // la risposta può arrivare prima che watchPosition restituisca l'id
  });
}

/** Distanza in metri tra due punti { lat, lon } (formula dell'emisenoverso, Terra sferica). */
export function distanza(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** La distanza più grande, in metri interi, tra i timbri che hanno una posizione; null se sono meno di due. */
export function distanzaMassima(timbri) {
  const p = timbri.filter((t) => t && t.lat != null && t.lon != null);
  if (p.length < 2) return null;
  let max = 0;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) max = Math.max(max, distanza(p[i], p[j]));
  return Math.round(max);
}

/**
 * Cosa dire quando un timbro non si salva per la posizione: poche parole, i passi per il telefono in uso e il pulsante giusto.
 * contesto: { iphone, app (installata sulla schermata Home), nativo (il browser ha il pulsante <geolocation>), nonSalvato }.
 * Restituisce { titolo, testo, passi, bottone (mostrare «Riprova»), nativo (mostrare il pulsante del browser) }.
 */
export function aiutoPosizione(esito, { iphone = false, app = false, nativo = false, nonSalvato = "" } = {}) {
  const motivo = {
    negata: "la posizione è bloccata",
    "non trovata": "il telefono non trova la posizione",
    imprecisa: `la posizione è troppo vaga (±${esito.migliore?.acc} m)`,
    assente: "questo browser non dà la posizione"
  }[esito.errore] || "la posizione non è disponibile";
  const titolo = nonSalvato ? `${nonSalvato}: ${motivo}.` : motivo[0].toUpperCase() + motivo.slice(1) + ".";
  const r = (testo, passi = [], bottone = true, conNativo = false) => ({ titolo, testo, passi, bottone, nativo: conNativo });
  if (esito.errore === "assente") return r("Apri Mora con Chrome o Safari aggiornati.", [], false);
  if (esito.errore === "negata") {
    if (nativo) return r("Tocca il pulsante qui sotto e scegli «Consenti».", [], false, true);
    if (iphone) return r("Per sbloccarla:", [
      "Apri Impostazioni › Privacy e sicurezza › Localizzazione e accendila.",
      "Tocca «Siti web di Safari», scegli «Mentre usi l'app» e accendi «Posizione esatta».",
      "Torna qui, tocca il pulsante e poi «Consenti»."
    ]);
    return r("Per sbloccarla:", app ? [
      "Apri Chrome › menu ⋮ › Impostazioni › Impostazioni sito › Posizione.",
      "Tocca utopia.dgrm.studio e scegli «Consenti».",
      "Torna qui e tocca il pulsante."
    ] : [
      "Tocca il simbolo a sinistra dell'indirizzo del sito, in alto.",
      "Apri «Autorizzazioni» e metti «Posizione» su «Consenti».",
      "Torna qui e tocca il pulsante."
    ]);
  }
  if (esito.errore === "imprecisa") return r(`Serve una posizione entro ${PRECISIONE_MAX_M} m: mettiti all'aperto e riprova.` +
    (iphone ? " Se capita sempre, accendi «Posizione esatta» in Impostazioni › Privacy e sicurezza › Localizzazione › Siti web di Safari." : ""));
  return r("Accendi la posizione del telefono: scorri dall'alto dello schermo e tocca l'icona della posizione. Poi riprova, meglio all'aperto.");
}

/**
 * Link per vedere un punto sulla mappa con un tocco. dove: "android" (app delle mappe del telefono),
 * "iphone" (Mappe di Apple) oppure "web" (OpenStreetMap, anche nel registro stampato). null se manca il punto.
 */
export function linkMappa(punto, { dove = "web", etichetta = "" } = {}) {
  if (!punto || punto.lat == null || punto.lon == null) return null;
  const { lat, lon } = punto;
  const nome = encodeURIComponent(etichetta || "Timbro");
  if (dove === "android") return `geo:${lat},${lon}?q=${lat},${lon}(${nome})`;
  if (dove === "iphone") return `https://maps.apple.com/?ll=${lat},${lon}&q=${nome}`;
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
}
