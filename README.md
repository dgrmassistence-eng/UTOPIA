# UTOPIA

Strumenti digitali gratuiti e open source per chi deve rispettare un obbligo di legge o far valere un diritto.
Un progetto di [DGRM Studio](https://dgrm.studio). Online su **utopia.dgrm.studio**.

## Strumenti

| Strumento | Cartella | Stato |
| --- | --- | --- |
| Cronometro attese per camionisti | `attese/` | Disponibile |
| Quaderno di campagna digitale | — | In costruzione |
| Assistente rifiuti RENTRI | — | In progettazione |

### Cronometro attese

Dal 2025 chi aspetta più di 90 minuti al carico o allo scarico ha diritto a 100 € per ogni ora o frazione
(art. 6-bis D.Lgs. 286/2005, modificato dall'art. 4 D.L. 73/2025, L. 105/2025). L'app:

- registra quattro timbri (arrivo, inizio e fine operazioni, partenza) con ora e posizione GPS;
- calcola l'indennizzo in diretta, anche oltre i tempi pattuiti per le operazioni;
- lega ogni timbro al precedente con un'impronta SHA-256: una modifica successiva si vede;
- prepara il testo della richiesta, il registro stampabile in PDF, lo storico per committente, l'export CSV e il backup;
- funziona offline e si installa sul telefono come un'app.

Il calcolo è in `attese/calcolo.js`, con i test in `tests/`. Il conteggio dall'orario di appuntamento in caso di arrivo
anticipato è un'interpretazione da verificare.

## Principi

- **Gratis**, senza pubblicità.
- **Dati sul dispositivo**: nessun server raccoglie i dati degli utenti.
- **Nessuna dipendenza esterna**: HTML, CSS e JavaScript serviti dal sito stesso. Il carattere è Archivo (licenza OFL, `assets/fonts/OFL.txt`).

## Sviluppo

Non serve installare niente. Per provare in locale:

```bash
python3 -m http.server 8765   # poi apri http://localhost:8765/attese/
npm test                      # test del calcolo (Node 20 o successivo)
```

Il GPS e il funzionamento offline richiedono HTTPS oppure `localhost`.

## Pubblicazione

Il sito è statico e si pubblica su Vercel collegando questo repository: ogni push su `main` va online.
Le regole di sicurezza sono in `vercel.json` (GPS permesso solo a questo sito, nessuno script esterno).
A ogni rilascio aggiorna `VERSIONE` in `sw.js`, così i telefoni scaricano i file nuovi.

## Licenza

[EUPL 1.2](LICENSE), la licenza open source dell'Unione Europea. Puoi usare, modificare e ridistribuire il codice;
chi distribuisce una versione modificata deve lasciarla aperta con la stessa licenza.

Gli strumenti aiutano a documentare e calcolare, ma non sostituiscono un consulente.
