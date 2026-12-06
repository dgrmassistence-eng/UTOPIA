/* UTOPIA · mappa — legge l'archivio della mappa (PMTiles) diviso in pezzi su R2 come se fosse un file unico.
   I pezzi servono perché wrangler carica al massimo 300 MiB per file: italia.pmtiles.000, .001, … */

/** Nome dell'oggetto R2 del pezzo i, per esempio italia.pmtiles.007. */
export const nomePezzo = (nome, i) => `${nome}.pmtiles.${String(i).padStart(3, "0")}`;

/** Sorgente per la libreria pmtiles: bucket è il binding R2, pezzo i byte di ogni pezzo, totale i byte dell'archivio. */
export class FonteAPezzi {
  constructor(bucket, nome, pezzo, totale) {
    if (!(pezzo > 0) || !(totale > 0)) throw new Error("dimensioni dell'archivio non valide");
    Object.assign(this, { bucket, nome, pezzo, totale });
  }
  getKey() { return this.nome; }
  async getBytes(offset, length) {
    if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < 0 || length < 0) throw new Error("intervallo non valido");
    const fine = Math.min(offset + length, this.totale);
    const out = new Uint8Array(Math.max(0, fine - offset));
    for (let pos = offset; pos < fine;) {
      const i = Math.floor(pos / this.pezzo);
      const dentro = pos - i * this.pezzo;
      const quanti = Math.min(fine - pos, this.pezzo - dentro);
      const obj = await this.bucket.get(nomePezzo(this.nome, i), { range: { offset: dentro, length: quanti } });
      if (!obj) throw new Error(`pezzo ${i} mancante`);
      const b = new Uint8Array(await obj.arrayBuffer());
      if (b.length !== quanti) throw new Error(`pezzo ${i}: letti ${b.length} byte invece di ${quanti}`);
      out.set(b, pos - offset);
      pos += quanti;
    }
    return { data: out.buffer };
  }
}

/** Legge un indirizzo come /italia/12/2180/1468.mvt: { z, x, y }, oppure null se non è una tile valida dell'archivio. */
export function leggiTile(percorso, nome) {
  const m = /^\/([a-z0-9-]+)\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.mvt$/.exec(percorso);
  if (!m || m[1] !== nome) return null;
  const [z, x, y] = [Number(m[2]), Number(m[3]), Number(m[4])];
  if (z > 15 || x >= 2 ** z || y >= 2 ** z) return null;
  return { z, x, y };
}
