# UTOPIA · mappa

La mappa dei timbri di Mora, servita da UTOPIA senza servizi esterni. Un Worker Cloudflare legge l'archivio
`italia.pmtiles` (basemap [Protomaps](https://protomaps.com), dati © OpenStreetMap, licenza ODbL) da un bucket R2
in giurisdizione UE e restituisce le tile vettoriali. Il sito lo raggiunge su `/mappa/tiles/…` grazie a una rewrite in
`vercel.json`, quindi il browser parla solo con utopia.dgrm.studio. La pagina è `/mappa/` (MapLibre GL JS, stile,
caratteri Noto Sans e simboli serviti dal sito, in `assets/mappa/`).

| Metodo | Percorso | Cosa fa |
| --- | --- | --- |
| GET/HEAD | `/italia/{z}/{x}/{y}.mvt` | Tile vettoriale (livelli 0-15); 204 se in quel punto non c'è niente |

## Perché l'archivio è a pezzi

`wrangler r2 object put` carica al massimo 300 MiB per file. L'archivio è diviso in pezzi da 256 MiB
(`italia.pmtiles.000`, `.001`, …) e `src/fonte.js` li legge come un file unico. Così basta l'accesso di wrangler,
senza chiavi API in più.

## Aggiornare la mappa

Con lo strumento ufficiale `pmtiles` (Protomaps) e un archivio giornaliero recente (`https://build.protomaps.com/AAAAMMGG.pmtiles`):

```bash
pmtiles extract https://build.protomaps.com/AAAAMMGG.pmtiles italia.pmtiles --region=italia-zona.geojson --maxzoom=15
pmtiles verify italia.pmtiles
split -b 268435456 -d -a 3 italia.pmtiles italia.pmtiles.       # pezzi da 256 MiB
npx wrangler r2 object put utopia-mappa/italia.pmtiles.000 --file italia.pmtiles.000 --remote --jurisdiction eu   # uno per pezzo
```

Poi aggiorna `TOTALE_BYTE` in `wrangler.toml` con la dimensione del nuovo archivio, elimina i pezzi in più se il numero
è sceso, e pubblica con `npm install && npm run deploy`. I test (`npm test` nella cartella principale) provano la
lettura a pezzi.
