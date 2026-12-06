/* UTOPIA · mappa — Worker Cloudflare che serve i pezzi di mappa (tile vettoriali) dell'archivio su R2, in UE.
   Il sito lo raggiunge su /mappa/tiles/… (rewrite in vercel.json): il browser parla solo con utopia.dgrm.studio.
   Dati © OpenStreetMap (ODbL), basemap Protomaps. */
import { PMTiles } from "pmtiles";
import { FonteAPezzi, leggiTile } from "./fonte.js";

let archivio = null; // resta tra una richiesta e l'altra: intestazione e indici dell'archivio restano in memoria

const intestazioni = (env) => ({
  "Content-Type": "application/x-protobuf",
  "Cache-Control": env.CACHE_CONTROL || "public, max-age=86400",
  "X-Content-Type-Options": "nosniff",
});

export default {
  async fetch(richiesta, env) {
    if (richiesta.method !== "GET" && richiesta.method !== "HEAD") {
      return new Response("Metodo non ammesso", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const tile = leggiTile(new URL(richiesta.url).pathname, env.NOME);
    if (!tile) return new Response("Non trovato", { status: 404 });
    archivio ??= new PMTiles(new FonteAPezzi(env.BUCKET, env.NOME, Number(env.PEZZO_BYTE), Number(env.TOTALE_BYTE)));
    try {
      const r = await archivio.getZxy(tile.z, tile.x, tile.y);
      if (!r || !r.data || r.data.byteLength === 0) return new Response(null, { status: 204, headers: intestazioni(env) });
      return new Response(richiesta.method === "HEAD" ? null : r.data, { headers: intestazioni(env) });
    } catch (e) {
      archivio = null; // al prossimo giro si rilegge l'archivio da capo
      console.error("mappa:", e && e.message);
      return new Response("Errore della mappa", { status: 502 });
    }
  },
};
