/* UTOPIA · Mora — impronte SHA-256: ogni evento del registro è legato a quello prima.
   Se dopo si cambia anche un solo dato, da quel punto in poi le impronte non tornano più. */

/** Impronta SHA-256 di un testo, in esadecimale. */
export async function sha256(testo) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(testo));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** I dati di un evento che entrano nell'impronta. I campi aggiunti dopo (fatto: quando è stata scritta una correzione)
    entrano solo se ci sono: così le impronte dei viaggi registrati prima restano valide. */
export const contenuto = (e) => JSON.stringify([e.tipo, e.evento, e.t, e.lat ?? null, e.lon ?? null, e.acc ?? null, e.motivo ?? null,
  ...(e.fatto != null ? [e.fatto] : [])]);

/** Aggiunge un evento alla catena del viaggio e ne calcola l'impronta. */
export async function aggiungi(v, e) {
  const prec = v.catena.length ? v.catena[v.catena.length - 1].h : "UTOPIA";
  e.h = await sha256(prec + "|" + contenuto(e));
  v.catena.push(e);
}

/** Ricalcola tutte le impronte: true se la catena è integra. */
export async function verifica(v) {
  let prec = "UTOPIA";
  for (const e of v.catena) {
    if (e.h !== await sha256(prec + "|" + contenuto(e))) return false;
    prec = e.h;
  }
  return true;
}
