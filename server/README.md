# UTOPIA · conto

Il piccolo server degli account facoltativi: un Worker Cloudflare con un database D1 nell'Unione europea.
Riceve solo archivi già cifrati sul telefono (AES-GCM 256, chiave derivata dal codice di recupero con PBKDF2):
non può leggerli. Accesso con un codice di 6 cifre via email (Resend), niente password.

Il sito lo raggiunge su `/api/conto/…` grazie a una rewrite in `vercel.json`, quindi il browser parla solo con utopia.dgrm.studio.

## Endpoint

| Metodo | Percorso | Cosa fa |
| --- | --- | --- |
| POST | `/accesso` `{email}` | Manda il codice (5 l'ora per indirizzo, tetto giornaliero `EMAIL_AL_GIORNO`) |
| POST | `/verifica` `{email, codice}` | Restituisce `{token, profilo}`; 5 tentativi per codice, 15 minuti |
| GET | `/io` | Email, profilo della chiave, elenco archivi |
| PUT | `/io/chiave` `{sale, verifica}` | Registra la prova della chiave, una volta sola |
| GET/PUT | `/archivio/:app` | Archivio cifrato di `georgica`, `mora` o `augia`; PUT con `versione_attesa`, 409 se un altro dispositivo ha salvato |
| POST | `/esci` | Chiude l'accesso su questo dispositivo |
| DELETE | `/io` | Elimina account e archivi |

## Messa in linea

```bash
npm install
npx wrangler login
npx wrangler d1 create utopia-conto --jurisdiction=eu   # copia database_id in wrangler.toml
npm run schema
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put PEPE      # una stringa casuale lunga
npm run deploy
```

I test (`npm test` nella cartella principale) provano il server su SQLite in memoria.
