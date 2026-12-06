/* UTOPIA · statistiche anonime, senza cookie.
   Manda solo il nome di un evento, la pagina e da dove arrivi (es. «instagram.com» o la campagna nel link).
   Niente identificativi, niente salvataggi sul telefono: sul server resta un totale per giorno. */
(() => {
  if (navigator.webdriver || navigator.doNotTrack === "1" || globalThis.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  const PERCORSI = { "/": "home", "/attese/": "mora", "/quaderno/": "georgica", "/rifiuti/": "augia", "/mora/": "pagina-mora", "/georgica/": "pagina-georgica",
    "/augia/": "pagina-augia", "/idee/": "idee", "/privacy/": "privacy", "/accesso/": "accesso" };
  const pagina = PERCORSI[location.pathname.replace(/index\.html$/, "")] || "altro";
  const q = new URLSearchParams(location.search);
  let fonte = q.get("utm_source") || q.get("da") || "";
  if (!fonte && document.referrer) { try { const h = new URL(document.referrer).hostname; if (h !== location.hostname) fonte = h; } catch {} }
  fonte = fonte.toLowerCase().replace(/^www\./, "").slice(0, 40) || "diretto";
  const manda = (e) => {
    const corpo = JSON.stringify({ e, p: pagina, f: fonte });
    try { if (navigator.sendBeacon?.("/sincro/conta/", new Blob([corpo], { type: "application/json" }))) return; } catch {}
    fetch("/sincro/conta/", { method: "POST", headers: { "content-type": "application/json" }, body: corpo, keepalive: true }).catch(() => {});
  };
  const comeApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  manda(comeApp ? "visita-app" : "visita");
  addEventListener("appinstalled", () => manda("installata"));
  // Primo uso: l'app non aveva ancora dati su questo telefono e ora li ha salvati.
  const CHIAVI = { mora: "utopia.attese.v1", georgica: "utopia.quaderno.v1", augia: "utopia.rifiuti.v1" };
  const chiave = CHIAVI[pagina];
  let nuovo = false;
  try { nuovo = Boolean(chiave) && localStorage.getItem(chiave) === null; } catch {}
  const controlla = () => { if (!nuovo) return; try { if (localStorage.getItem(chiave) !== null) { nuovo = false; manda("primo-uso"); } } catch {} };
  addEventListener("pagehide", controlla);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") controlla(); });
  setInterval(controlla, 30000);
  // Clic verso il codice sorgente su GitHub
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("a[href]");
    if (a && /github\.com\/dgrmassistence-eng\/UTOPIA/i.test(a.href)) manda("codice");
  }, true);
})();
