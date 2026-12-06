-- UTOPIA · conto: account facoltativi e copie cifrate. Il server non vede mai i dati in chiaro.
CREATE TABLE IF NOT EXISTS utenti (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  creato INTEGER NOT NULL,
  ultimo_accesso INTEGER
);
-- Chiave dell'utente: solo il sale e una prova per riconoscere il codice di recupero, mai la chiave.
CREATE TABLE IF NOT EXISTS profili (
  utente TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE,
  sale TEXT NOT NULL,
  verifica TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS codici (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  impronta TEXT NOT NULL,
  creato INTEGER NOT NULL,
  scade INTEGER NOT NULL,
  tentativi INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS codici_email ON codici(email, creato);
CREATE INDEX IF NOT EXISTS codici_creato ON codici(creato);
CREATE TABLE IF NOT EXISTS sessioni (
  impronta TEXT PRIMARY KEY,
  utente TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  creato INTEGER NOT NULL,
  scade INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessioni_utente ON sessioni(utente);
CREATE TABLE IF NOT EXISTS archivi (
  utente TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE,
  app TEXT NOT NULL,
  versione INTEGER NOT NULL,
  dati TEXT NOT NULL,
  aggiornato INTEGER NOT NULL,
  PRIMARY KEY (utente, app)
);
-- Statistiche anonime: solo totali per giorno. Nessun indirizzo IP, nessun identificativo, nessun cookie.
CREATE TABLE IF NOT EXISTS conteggi (
  giorno TEXT NOT NULL,
  evento TEXT NOT NULL,
  pagina TEXT NOT NULL,
  fonte TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (giorno, evento, pagina, fonte)
);
