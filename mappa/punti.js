/* UTOPIA · mappa — i punti da mostrare arrivano nell'indirizzo: ?p=lat,lon,precisione,nome (ripetibile). */

/** Legge i punti dall'indirizzo: solo coordinate valide, al massimo 20. */
export function leggiPunti(search) {
  const punti = [];
  for (const v of new URLSearchParams(search).getAll("p")) {
    if (punti.length === 20) break;
    const [la, lo, ac, ...resto] = v.split(",");
    const lat = Number(la), lon = Number(lo), acc = Number(ac);
    if (la === undefined || lo === undefined || la === "" || lo === "") continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    punti.push({ lat, lon, acc: Number.isFinite(acc) && acc > 0 ? Math.min(Math.round(acc), 5000) : 0, nome: (resto.join(",").trim() || "Timbro").slice(0, 60) });
  }
  return punti;
}

/** Cerchio di raggio in metri attorno al punto, come anello GeoJSON [lon, lat] chiuso. */
export function cerchio(lat, lon, raggio, lati = 48) {
  const dLat = (raggio / 6371008.8) * (180 / Math.PI);
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  const anello = [];
  for (let i = 0; i < lati; i++) {
    const a = (i / lati) * 2 * Math.PI;
    anello.push([+(lon + dLon * Math.cos(a)).toFixed(7), +(lat + dLat * Math.sin(a)).toFixed(7)]);
  }
  anello.push([...anello[0]]);
  return anello;
}

/** Riquadro che contiene tutti i punti: [[ovest, sud], [est, nord]]. */
export const limiti = (punti) => [
  [Math.min(...punti.map((p) => p.lon)), Math.min(...punti.map((p) => p.lat))],
  [Math.max(...punti.map((p) => p.lon)), Math.max(...punti.map((p) => p.lat))],
];
