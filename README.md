# UTOPIA

Strumenti digitali gratuiti e open source per chi deve rispettare un obbligo di legge o far valere un diritto.
Un progetto di [DGRM Studio](https://dgrm.studio). Online su **utopia.dgrm.studio**.

## Pagine del sito

- `/` home a catalogo; `/idee/` proponi un'idea ed elenco delle proposte con il loro stato (da aggiornare a mano in `idee/index.html`); `/privacy/` privacy e note legali; `/mappa/` mappa dei timbri (non indicizzata); `404.html`.
- Simbolo in `assets/icona.svg`, icone degli strumenti in `assets/icone/`, anteprime social 1200×630 in `assets/social/`.

## Identità dei prodotti

Ogni strumento è un prodotto UTOPIA con nome classico, simbolo, accento di colore e tono di voce propri. Gli accenti sono
nelle classi `.p-mora`, `.p-georgica`, `.p-augia` di `assets/base.css` (contrasti WCAG AA in modo chiaro e scuro).

| Prodotto | Simbolo | Accento | Payoff | Tono di voce |
| --- | --- | --- | --- | --- |
| Mora (`/mora/`) | clessidra | rame #d98c4a | Il tuo tempo d'attesa ha un prezzo. Mora lo mette per iscritto. | Diretto e concreto, come un collega di strada: frasi brevi, numeri chiari, niente giri di parole. |
| Georgica (`/georgica/`) | spiga di grano | oro oliva #b8b14a | Il quaderno di campagna, scritto in campo. | Calmo e preciso, con rispetto per chi lavora la terra: parole del mestiere, istruzioni chiare, nessuna fretta. |
| Augia (`/augia/`) | arco della stalla con due fiumi | argento d'acqua #8fb8c2 | Rimetti ordine nei rifiuti, senza chiamare il consulente per ogni dubbio. | Rassicurante e ordinato: spiega le regole passo passo, in parole semplici, senza sigle non spiegate. |

## Strumenti

| Strumento | Cartella | Stato |
| --- | --- | --- |
| Mora, cronometro attese per camionisti | `attese/` | Disponibile |
| Georgica, quaderno di campagna digitale | `quaderno/` | Disponibile |
| Augia, assistente rifiuti RENTRI | `rifiuti/` | Disponibile (fase 1, senza collegamento a RENTRI) |

### Mora · cronometro attese

Dal 2025 chi aspetta più di 90 minuti al carico o allo scarico ha diritto a 100 € per ogni ora o frazione
(art. 6-bis D.Lgs. 286/2005, modificato dall'art. 4 D.L. 73/2025, L. 105/2025). L'app:

- registra quattro timbri (arrivo, inizio e fine operazioni, partenza) con ora e posizione GPS: la posizione è obbligatoria e il timbro si salva solo con una precisione entro 200 m;
- se la posizione è bloccata, spenta o vaga, lo dice sulla stessa schermata con i passi per quel telefono e un pulsante per riprovare; su Chrome 144 e successivi mostra il pulsante del browser (`<geolocation>`) che riattiva la posizione anche dopo un rifiuto;
- mostra i timbri sulla mappa di UTOPIA (`/mappa/`), servita da noi senza servizi esterni: dati © OpenStreetMap tramite Protomaps, archivio su Cloudflare R2 in UE (`server/mappa/`), disegno con MapLibre GL JS; anche le coordinate del registro stampato aprono questa mappa;
- calcola l'indennizzo in diretta, anche oltre i tempi pattuiti per le operazioni;
- lega ogni timbro al precedente con un'impronta SHA-256: una modifica successiva si vede; le correzioni restano scritte con motivo, ora e luogo in cui sono state fatte;
- prepara il testo della richiesta, il registro stampabile in PDF, lo storico per committente, l'export CSV e il backup;
- funziona offline e si installa sul telefono come un'app.

Il calcolo è in `attese/calcolo.js`, la ricerca della posizione in `attese/posizione.js` e le impronte in `attese/impronte.js`, con i test in `tests/`. Il conteggio dall'orario di appuntamento in caso di arrivo
anticipato è un'interpretazione da verificare.

### Georgica · quaderno di campagna digitale

Dal 1° gennaio 2027 il registro dei trattamenti fitosanitari va tenuto in formato elettronico leggibile da macchina
(Reg. UE 1107/2009 art. 67, Reg. di esecuzione UE 2023/564, proroga del Reg. UE 2025/2203). L'app:

- registra un trattamento in quattro passi (dove, prodotto, dose, conferma), anche senza rete;
- cerca il prodotto nella banca dati del Ministero della Salute inclusa nell'app e avvisa se è revocato o scaduto;
- calcola la quantità totale e la data minima di raccolta dal tempo di carenza;
- salva gli appezzamenti una volta sola, con coltura e codice EPPO;
- tiene traccia di correzioni ed eliminazioni con una catena di impronte SHA-256;
- esporta il registro in CSV e JSON e lo stampa in PDF; copia di sicurezza su file.

La logica è in `quaderno/registro.js`, con i test in `tests/`. Le linee guida italiane sul formato non sono ancora
uscite: l'export segue i campi del regolamento UE e andrà adeguato.

L'elenco dei prodotti (`quaderno/prodotti.json`) viene dai dati aperti del Ministero della Salute
(Italian Open Data Licence v2.0). Per aggiornarlo:

```bash
node strumenti/aggiorna-prodotti.mjs
```

### Augia · assistente rifiuti RENTRI

Il registro di carico e scarico e il formulario (FIR) si tengono in digitale su RENTRI; dal 16 settembre 2026 gli
iscritti usano solo il FIR digitale. Lo Stato offre già servizi gratuiti: l'assistente non li sostituisce e non invia
dati, ma guida l'impresa (fase 1 della specifica):

- dice se l'impresa è probabilmente obbligata al registro e all'iscrizione (art. 190 D.Lgs. 152/2006);
- trova il codice EER descrivendo il rifiuto a parole, segnala i codici «a specchio» e i pericolosi;
- numera carichi e scarichi come il registro ufficiale e calcola il termine di 10 giorni lavorativi per annotarli;
- mostra campo per campo cosa scrivere su RENTRI (istruzioni del D.D. 210/2026);
- tiene il conto del deposito temporaneo (art. 185-bis) e prepara le scadenze per il calendario del telefono.

La logica è in `rifiuti/norme.js`, con i test in `tests/`. L'elenco europeo dei rifiuti (`rifiuti/eer.json`) si
rigenera dai testi ufficiali dell'UE con `node strumenti/aggiorna-eer.mjs`.

## Principi

- **Gratis**, senza pubblicità.
- **Dati sul dispositivo**: nessun server raccoglie i dati degli utenti.
- **Nessuna dipendenza esterna**: HTML, CSS e JavaScript serviti dal sito stesso. Il carattere è Archivo (licenza OFL, `assets/fonts/OFL.txt`). La mappa usa MapLibre GL JS (BSD-3), gli stili e i simboli di Protomaps («grayscale» per il tema Giorno, con le icone dei luoghi dello stile «light», e «dark» per il tema Notte) e i caratteri Noto Sans (OFL), tutti in `assets/mappa/`. Sulla mappa i luoghi più utili a chi guida (carburante, parcheggi, bagni, ospedali, farmacie, polizia, stazioni, porti, aeroporti) hanno icona e nome; gli altri sono piccoli punti: si toccano per leggerne il nome (`mappa/luoghi.js`).

## Sviluppo

Non serve installare niente. Per provare in locale:

```bash
python3 -m http.server 8765   # poi apri http://localhost:8765/attese/, /quaderno/ o /rifiuti/
npm test                      # test (Node 20 o successivo)
```

Il GPS e il funzionamento offline richiedono HTTPS oppure `localhost`.

## Pubblicazione

Il sito è statico e si pubblica sul progetto Vercel `utopia` con la CLI (`vercel --prod`) dalla copia aggiornata di `main`.
Le regole di sicurezza sono in `vercel.json` (GPS permesso solo a questo sito, nessuno script esterno).
A ogni rilascio aggiorna `VERSIONE` in `sw.js`, così i telefoni scaricano i file nuovi.

## Licenza

[EUPL 1.2](LICENSE), la licenza open source dell'Unione Europea. Puoi usare, modificare e ridistribuire il codice;
chi distribuisce una versione modificata deve lasciarla aperta con la stessa licenza.

Gli strumenti aiutano a documentare e calcolare, ma non sostituiscono un consulente.
