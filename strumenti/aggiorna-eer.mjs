/* UTOPIA · Assistente rifiuti — genera l'elenco europeo dei rifiuti (EER) in italiano.
   Fonte: Decisione 2014/955/UE (allegato della Decisione 2000/532/CE sostituito per intero) e
   Decisione delegata (UE) 2025/934 (rifiuti di batterie), testi ufficiali dall'Ufficio delle pubblicazioni dell'UE.
   Uso:  node strumenti/aggiorna-eer.mjs [2014-955.xhtml] [2025-934.xhtml]
   Senza argomenti scarica i due testi. Scrive rifiuti/eer.json. */
import { readFile, writeFile } from "node:fs/promises";

const FONTI = {
  base: "http://publications.europa.eu/resource/celex/32014D0955",
  batterie: "http://publications.europa.eu/resource/celex/32025D0934"
};

async function testo(url) {
  const r = await fetch(url, { headers: { Accept: "application/xhtml+xml", "Accept-Language": "ita" } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}

/* XHTML → righe di testo pulite. */
export function righe(xhtml) {
  return xhtml
    .replace(/<[^>]+>/g, "\n")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/ /g, " ")
    .split("\n").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

const CODICE = /^«?(\d{2})(?: (\d{2}))?(?: (\d{2}))?(\*)?$/;

/** Elenco [codice, descrizione, pericoloso] dalle righe di un testo, a partire dalla prima voce «01». */
export function voci(linee, daCapitolo = "01") {
  const out = [];
  let inizio = linee.findIndex((l, i) => l === daCapitolo && /^[A-Z]|^[a-zà-ù]/.test(linee[i + 1] || "") && linee[i + 2] === daCapitolo + " 01");
  if (inizio < 0) inizio = 0;
  for (let i = inizio; i < linee.length - 1; i++) {
    const m = CODICE.exec(linee[i]);
    if (!m) continue;
    // L'asterisco dei rifiuti pericolosi a volte è su una riga a sé.
    const asterisco = linee[i + 1] === "*";
    const desc = linee[i + (asterisco ? 2 : 1)].replace(/»;?$/, "").trim();
    if (CODICE.test(desc) || /^\d+\)$/.test(desc)) continue;
    const codice = [m[1], m[2], m[3]].filter(Boolean).join(" ");
    out.push([codice, desc, Boolean(m[4]) || asterisco]);
  }
  return out;
}

/** Applica le modifiche della Decisione (UE) 2025/934: sostituisce il capitolo 16 06, toglie 19 02 11, aggiunge le voci nuove. */
export function applicaBatterie(base, modifiche) {
  const nuove = new Map(modifiche.map((v) => [v[0], v]));
  const elenco = base.filter(([c]) => !c.startsWith("16 06") && c !== "19 02 11");
  for (const v of modifiche) {
    const i = elenco.findIndex(([c]) => c === v[0]);
    if (i >= 0) elenco[i] = v; else elenco.push(v);
  }
  elenco.sort((a, b) => a[0].localeCompare(b[0]));
  return { elenco, nuove: nuove.size };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.argv[2] ? await readFile(process.argv[2], "utf8") : await testo(FONTI.base);
  const bat = process.argv[3] ? await readFile(process.argv[3], "utf8") : await testo(FONTI.batterie);
  const vociBase = voci(righe(base));
  const linBat = righe(bat);
  const vociBat = voci(linBat.slice(linBat.findIndex((l) => l === "ALLEGATO")), "xx").filter(([c]) => c.length > 2);
  const { elenco } = applicaBatterie(vociBase, vociBat);
  const out = {
    formato: "utopia.rifiuti.eer.v1",
    fonte: "Decisione 2000/532/CE, allegato sostituito dalla Decisione 2014/955/UE e modificato dalla Decisione delegata (UE) 2025/934",
    campi: ["codice", "descrizione", "pericoloso"],
    voci: elenco
  };
  await writeFile(new URL("../rifiuti/eer.json", import.meta.url), JSON.stringify(out));
  const n = elenco.filter((v) => v[0].length === 8).length;
  console.log(`Scritte ${elenco.length} righe, ${n} codici a sei cifre (${elenco.filter((v) => v[2]).length} pericolosi).`);
}
