/* UTOPIA · service worker: tiene in memoria i file degli strumenti per usarli senza rete.
   Cambia VERSIONE a ogni rilascio, così i telefoni scaricano i file nuovi. */
const VERSIONE = "utopia-2026-12-06-18";
const FILE = [
  "/", "/index.html", "/home.css", "/registra-sw.js", "/manifest.webmanifest", "/app.webmanifest",
  "/idee/", "/idee/index.html", "/idee/idee.css", "/idee/idee.js", "/privacy/", "/privacy/index.html",
  "/mora/", "/mora/index.html", "/georgica/", "/georgica/index.html", "/augia/", "/augia/index.html", "/assets/prodotto.css",
  "/assets/base.css", "/assets/conto.js", "/assets/tema.js", "/assets/accedi.js", "/assets/prodotti.js", "/accesso/", "/accesso/index.html", "/accesso/accesso.js", "/assets/conta.js", "/assets/fonts/archivo.woff2", "/assets/fonts/plexmono-500.woff2",
  "/assets/copertine/utopia-720.webp", "/assets/copertine/utopia-1080.webp", "/assets/copertine/mora-720.webp", "/assets/copertine/mora-1080.webp",
  "/assets/copertine/georgica-720.webp", "/assets/copertine/georgica-1080.webp", "/assets/copertine/augia-720.webp", "/assets/copertine/augia-1080.webp", "/assets/icona.svg", "/assets/icona-192.png",
  "/assets/icone/attese.svg", "/assets/icone/quaderno.svg", "/assets/icone/rifiuti.svg",
  "/assets/icone/attese-192.png", "/assets/icone/quaderno-192.png", "/assets/icone/rifiuti-192.png",
  "/attese/", "/attese/index.html", "/attese/attese.css", "/attese/app.js", "/attese/calcolo.js", "/attese/posizione.js", "/attese/impronte.js",
  "/quaderno/", "/quaderno/index.html", "/quaderno/quaderno.css", "/quaderno/app.js", "/quaderno/registro.js",
  "/quaderno/prodotti.json", "/quaderno/manifest.webmanifest",
  "/rifiuti/", "/rifiuti/index.html", "/rifiuti/rifiuti.css", "/rifiuti/app.js", "/rifiuti/norme.js",
  "/rifiuti/eer.json", "/rifiuti/manifest.webmanifest"
];
/* Senza rete, una pagina non salvata ricade sulla pagina principale del suo strumento. */
const STRUMENTI = ["/attese/", "/quaderno/", "/rifiuti/"];
const ripiego = (url) => STRUMENTI.find((s) => new URL(url).pathname.startsWith(s)) || "/";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== VERSIONE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
/* Prima la rete (così si vede sempre l'ultima versione), poi la copia salvata se la rete manca. */
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/sincro/") || u.pathname.startsWith("/mappa/tiles/")) return;
  e.respondWith(
    fetch(e.request).then((r) => {
      if (r.ok) { const copia = r.clone(); caches.open(VERSIONE).then((c) => c.put(e.request, copia)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match(ripiego(e.request.url))))
  );
});
